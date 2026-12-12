-- Additive request children. The parent remains the existing canonical Sales enquiry.
CREATE TABLE rt_request_documents (
 id uuid PRIMARY KEY, enquiry_ref text NOT NULL, kind text NOT NULL CHECK(kind IN ('aadhaar','pan','receipt','supporting')),
 instruction text NOT NULL CHECK(instruction IN ('clear','complete','receipt','supporting')), language text NOT NULL CHECK(language IN ('en','te','hi','or')),
 state text NOT NULL DEFAULT 'Requested' CHECK(state IN ('Requested','Received','Under review','Replacement requested','Accepted for this request')),
 revision integer NOT NULL DEFAULT 0, current_version uuid, requested_by uuid NOT NULL REFERENCES rt_accounts(id), requested_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 UNIQUE(enquiry_ref,kind)
);
CREATE TABLE rt_request_document_versions (
 id uuid PRIMARY KEY, document_id uuid NOT NULL REFERENCES rt_request_documents(id), number integer NOT NULL,
 original bytea NOT NULL, private_filename text NOT NULL, checksum text NOT NULL, mime text NOT NULL, size integer NOT NULL CHECK(size>0 AND size<=10485760),
 pages integer NOT NULL CHECK(pages BETWEEN 1 AND 20), uploaded_by uuid NOT NULL REFERENCES rt_accounts(id), created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 review text NOT NULL DEFAULT 'Received' CHECK(review IN ('Received','Under review','Replacement requested','Accepted for this request')), UNIQUE(document_id,number),UNIQUE(id,document_id)
);
ALTER TABLE rt_request_documents ADD CONSTRAINT request_current_version FOREIGN KEY(current_version,id) REFERENCES rt_request_document_versions(id,document_id);
CREATE TABLE rt_request_display_copies (
 id uuid PRIMARY KEY, source_version uuid NOT NULL REFERENCES rt_request_document_versions(id), source_checksum text NOT NULL,
 bytes bytea NOT NULL, checksum text NOT NULL, mime text NOT NULL, pages integer NOT NULL, size integer NOT NULL,
 approved_by uuid NOT NULL REFERENCES rt_accounts(id), approved_at timestamptz NOT NULL DEFAULT clock_timestamp(), revision integer NOT NULL,
 UNIQUE(source_version,revision)
);
CREATE TABLE rt_request_message_publications (
 id uuid PRIMARY KEY, enquiry_ref text NOT NULL, message_id text NOT NULL, source_checksum text NOT NULL,
 body text NOT NULL, language text NOT NULL CHECK(language IN ('en','te','hi','or')), revision integer NOT NULL,
 approved_by uuid NOT NULL REFERENCES rt_accounts(id), approved_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 UNIQUE(enquiry_ref,message_id,revision)
);
CREATE TABLE rt_request_activity (
 id bigserial PRIMARY KEY, enquiry_ref text NOT NULL, actor_id uuid NOT NULL REFERENCES rt_accounts(id),
 kind text NOT NULL, document_id uuid REFERENCES rt_request_documents(id), version_id uuid REFERENCES rt_request_document_versions(id),
 at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX request_documents_parent ON rt_request_documents(enquiry_ref,requested_at);
CREATE INDEX request_activity_parent ON rt_request_activity(enquiry_ref,id DESC);
REVOKE ALL ON rt_request_documents,rt_request_document_versions,rt_request_display_copies,rt_request_message_publications,rt_request_activity FROM PUBLIC;
