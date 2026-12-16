-- Sales-only versions. Customer originals, permissions, version numbers and
-- approved display copies remain in the request workspace.
CREATE TABLE rt_sales_document_versions (
 id uuid PRIMARY KEY, document_id uuid NOT NULL, enquiry_ref text NOT NULL,
 kind text NOT NULL CHECK(kind IN ('aadhaar','pan','supporting','receipt')),
 sequence integer NOT NULL CHECK(CASE WHEN kind='supporting' THEN sequence>=1 ELSE sequence=0 END),
 number integer NOT NULL CHECK(number>=1), extension text NOT NULL CHECK(extension IN ('pdf','png','jpg','jpeg')),
 uploaded_by uuid NOT NULL REFERENCES rt_accounts(id), created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 mime text NOT NULL, size integer NOT NULL CHECK(size BETWEEN 1 AND 10485760),
 pages integer NOT NULL CHECK(pages BETWEEN 1 AND 20), checksum text NOT NULL,
 remarks text NOT NULL DEFAULT '' CHECK(length(remarks)<=500),
 original bytea, request_version uuid UNIQUE REFERENCES rt_request_document_versions(id),
 removed_at timestamptz, removed_by uuid REFERENCES rt_accounts(id),
 CHECK((request_version IS NULL AND original IS NOT NULL AND kind<>'receipt') OR
       (request_version IS NOT NULL AND id=request_version AND original IS NULL)),
 CHECK((removed_at IS NULL AND removed_by IS NULL) OR
       (kind='supporting' AND removed_at IS NOT NULL AND removed_by IS NOT NULL)),
 UNIQUE(enquiry_ref,kind,sequence,number), UNIQUE(document_id,number)
);
REVOKE ALL ON rt_sales_document_versions FROM PUBLIC;

-- Prevent an insert between backfill and trigger creation on an upgrade.
LOCK TABLE rt_request_document_versions IN SHARE ROW EXCLUSIVE MODE;
-- Backfill metadata only. The request workspace has at most one slot per kind.
INSERT INTO rt_sales_document_versions
 (id,document_id,enquiry_ref,kind,sequence,number,extension,uploaded_by,created_at,mime,size,pages,checksum,request_version)
 SELECT v.id,d.id,d.enquiry_ref,d.kind,CASE WHEN d.kind='supporting' THEN 1 ELSE 0 END,v.number,
 CASE WHEN v.mime='application/pdf' THEN 'pdf' WHEN v.mime='image/png' THEN 'png'
      WHEN lower(right(v.private_filename,5))='.jpeg' THEN 'jpeg' ELSE 'jpg' END,
 v.uploaded_by,v.created_at,v.mime,v.size,v.pages,v.checksum,v.id
 FROM rt_request_document_versions v JOIN rt_request_documents d ON d.id=v.document_id;

-- Request and Sales writes both hold the existing enquiry transaction lock.
-- A later customer version follows its original slot, even after a private replacement.
CREATE FUNCTION rt_index_request_version() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
 parent rt_request_documents%ROWTYPE;
 slot uuid;
 seq integer;
 revision integer;
BEGIN
 SELECT * INTO STRICT parent FROM rt_request_documents WHERE id=NEW.document_id;
 SELECT document_id,sequence,number INTO slot,seq,revision FROM rt_sales_document_versions
 WHERE enquiry_ref=parent.enquiry_ref AND kind=parent.kind
 AND (parent.kind<>'supporting' OR document_id=(
   SELECT i.document_id FROM rt_sales_document_versions i
   JOIN rt_request_document_versions r ON r.id=i.request_version
   WHERE r.document_id=parent.id ORDER BY r.number DESC LIMIT 1
 )) ORDER BY number DESC LIMIT 1;
 -- An upload to a previously retired customer slot starts a new supporting
 -- number. Keep both the old slot and the customer-facing version chain.
 IF slot IS NOT NULL AND EXISTS(SELECT 1 FROM rt_sales_document_versions
  WHERE document_id=slot AND number=revision AND removed_at IS NOT NULL) THEN
   slot:=NULL;
 END IF;
 IF slot IS NULL THEN
   slot:=CASE WHEN NEW.number>1 THEN gen_random_uuid() ELSE parent.id END;
   revision:=0;
   seq:=0;
   IF parent.kind='supporting' THEN
     SELECT coalesce(max(sequence),0)+1 INTO seq FROM rt_sales_document_versions
      WHERE enquiry_ref=parent.enquiry_ref AND kind='supporting';
   END IF;
 END IF;
 INSERT INTO rt_sales_document_versions
 (id,document_id,enquiry_ref,kind,sequence,number,extension,uploaded_by,created_at,mime,size,pages,checksum,request_version)
 VALUES (NEW.id,slot,parent.enquiry_ref,parent.kind,seq,revision+1,
 CASE WHEN NEW.mime='application/pdf' THEN 'pdf' WHEN NEW.mime='image/png' THEN 'png'
      WHEN lower(right(NEW.private_filename,5))='.jpeg' THEN 'jpeg' ELSE 'jpg' END,
 NEW.uploaded_by,NEW.created_at,NEW.mime,NEW.size,NEW.pages,NEW.checksum,NEW.id);
 RETURN NEW;
END $$;
CREATE TRIGGER rt_request_sales_index AFTER INSERT ON rt_request_document_versions
 FOR EACH ROW EXECUTE FUNCTION rt_index_request_version();

-- A removed head retires the slot without promoting a superseded version.
CREATE VIEW rt_sales_document_index AS
 SELECT id,document_id,enquiry_ref,kind,sequence,number,extension,uploaded_by,created_at,mime,size,pages,
        request_version,removed_at,removed_by,remarks,
        first_value(CASE WHEN removed_at IS NULL THEN id END)
          OVER (PARTITION BY enquiry_ref,document_id ORDER BY number DESC) AS current_version
 FROM rt_sales_document_versions;
