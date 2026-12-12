# Private request review and publication

I2-11 keeps the existing Sales enquiry as the parent for documents and messages. The website receives metadata, controlled templates and explicitly approved amount-free representations. It never receives original uploaded bytes, private filenames or unapproved custom bodies. Document review and display publication are separate actions.

## Operator prerequisites

Run this local tool on a trusted operator machine with the intended application's database configuration. Set `REVIEW_LOGIN` and `REVIEW_PASSWORD` in the process environment for an active Sales/admin account with Sales change permission. Do not put passwords in arguments, manifests, source control or logs. The tool authenticates through the existing account service and signs out on completion.

Use an absolute private directory outside the application checkout and every web-served directory. Restrict access to authorised operators using the host's filesystem permissions; Windows operators must configure the directory ACL because POSIX mode `0600` is not a Windows ACL. Source exports and manifests may contain personal or financial information. Retain them according to the organisation's existing evidence policy. They are never website assets.

The commands below illustrate operation; replace environment-file and private paths for the intended environment. They were exercised only against the isolated I2-11 review database. This document is not a UAT deployment instruction.

## Publish a document display copy

1. Read the current document version ID from the authorised request metadata. Export that exact original privately:

   ```text
   node --env-file=.env.server server/request-review.ts export-document ENQ-0001 VERSION_UUID ABSOLUTE_PRIVATE_SOURCE_PATH
   ```

   This creates the source and a neighbouring `.review.json` manifest without overwriting existing files. The manifest includes the source checksum, current publication revision and a fresh operation ID.

2. An authorised reviewer examines the source outside the website and prepares a faithful amount-free PDF, JPEG or PNG. Review the entire representation, including all pages, visible content, text layers and metadata. Do not fabricate identity, payment or bank evidence. An unchanged amount-free original still needs this explicit review.

3. In the private manifest, set `preparedFile` to the absolute path of the approved copy, set its actual `mime`, and change `attestation` to `reviewed-amount-free` only after completing that review. Preserve the exact `reference`, `versionId`, `sourceChecksum`, `expectedPublicationRevision` and `operationId`.

4. Publish:

   ```text
   node --env-file=.env.server server/request-review.ts apply ABSOLUTE_PRIVATE_MANIFEST_PATH
   ```

Publication stores a separate immutable copy, checksum, source-version link, reviewer, server time and publication revision. It does not accept the document for business purposes. A newer upload starts at Received without inheriting acceptance or a preview. Stale-version or concurrent-publication manifests fail; re-export and review the actual current source before preparing a new intent. Retrying the same unchanged manifest uses the same operation ID and is idempotent.

Corrections use a new operation ID and the current publication revision. Old publications remain private audit history; old copy URLs cannot bypass the current approved publication. Earlier uploaded versions retain their own approved copies where present. A corrected current publication never overwrites the preserved original.

## Capture and publish an off-site conversation note

Capture only an actual conversation, keeping its writer language and channel. Use a private JSON manifest with this envelope:

```json
{
  "operationId": "NEW_UUID",
  "reference": "EXISTING_ENQ_REFERENCE",
  "action": "capture-note",
  "data": {
    "body": "Original note captured through the authorised off-site process",
    "language": "en",
    "channel": "Telephone"
  }
}
```

Allowed languages are `en`, `te`, `hi`, `or`; channels are `Telephone`, `In person`, `External correspondence`. Apply it with the same CLI. The saved item appears as Sales-recorded and Received for review; no raw text is returned to the website. The returned `id` is the message identity. It does not impersonate a website customer message or confirm that a callback occurred.

Export an existing custom message for review:

```text
node --env-file=.env.server server/request-review.ts export-message EXISTING_ENQ_REFERENCE MESSAGE_ID ABSOLUTE_PRIVATE_JSON_PATH
```

The export contains the original message, `sourceChecksum` and `publicationRevision`. Prepare another private manifest:

```json
{
  "operationId": "NEW_UUID",
  "reference": "EXISTING_ENQ_REFERENCE",
  "action": "publish-text",
  "data": {
    "messageId": "EXPORTED_MESSAGE_ID",
    "sourceChecksum": "EXPORTED_SOURCE_CHECKSUM",
    "expectedPublicationRevision": 0,
    "body": "Faithful, manually reviewed amount-free display text",
    "language": "en",
    "attestation": "reviewed-amount-free"
  }
}
```

Use the exported revision instead of the example zero, preserve the writer's language, and apply it. Corrections add a new publication revision with a new operation ID. Originals remain unchanged. Controlled website templates and the I2-10 system message cannot be rewritten by this tool.

## Limits and controls

- Central policy: PDF, JPEG and PNG; 10 MiB per file; 20 megapixels per image; 20 PDF pages. No gallery-image-count limit applies.
- Original bytes and original filename stay in private PostgreSQL storage. Filename extension, MIME and decoded content must agree. Images must decode completely; animated/multiframe images are rejected. Approved images are re-encoded to strip ancillary metadata.
- PDF validation runs in a bounded worker, parses every page and rejects encryption, forms, scripts, attachments, actions and annotations. This is intentionally a restricted document subset, not a general PDF upload facility.
- There is no new antivirus, OCR or automatic redaction service. File validation and a text regex are supplementary checks, not proof that every monetary figure has been removed. The approval is a human operational responsibility.
- Publication is available only through this authenticated local CLI/service. No source-export, raw-text editor or publication endpoint is mounted on HTTP. Customers cannot publish their own source by setting a flag.
- The website shows an unavailable state until a copy exists. It does not claim a preparation job is running. Download and preview both recheck the parent request, permissions and exact current publication. No original-file fallback exists.

I2-12 should reuse `RequestWorkspaceService`, `RequestDocumentViewer`, document IDs/version IDs/revisions and the canonical enquiry reference. I2-13 must reuse safe templates or approved text for notifications and retain explicit source/version relationships; this feature does not submit documents to banks or send SMS.
