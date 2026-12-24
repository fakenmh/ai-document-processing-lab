const MAX_SIZE = 64 * 1024;
const MUNICIPALITIES = new Set(['DEMO-MUN-01', 'DEMO-MUN-02']);

function validFile(file) {
  return file?.mimeType === 'application/pdf' &&
    Buffer.isBuffer(file.bytes) &&
    file.bytes.length >= 5 && file.bytes.length <= MAX_SIZE &&
    file.bytes.subarray(0, 5).toString() === '%PDF-';
}

function validExtraction(data) {
  return data != null && typeof data === 'object' &&
    typeof data.identityRef === 'string' && /^DEMO-ID-\d{3}$/.test(data.identityRef) &&
    typeof data.municipalityRef === 'string' && /^DEMO-MUN-\d{2}$/.test(data.municipalityRef);
}

export async function processDocument({ file, register = false, requestRef }, { store, auditor, erp }) {
  const record = store.create(requestRef);
  const finish = (status, event) => {
    store.transition(record, status, event);
    return store.snapshot(record);
  };
  if (typeof register !== 'boolean') return finish('rejected', 'invalid_registration_flag');
  if (!validFile(file)) return finish('rejected', 'file_invalid');
  store.transition(record, 'validated', 'file_validated');
  let audit;
  try {
    audit = await auditor(file);
  } catch {
    return finish('review_required', 'audit_error');
  }
  if (audit?.status === 'rejected') return finish('rejected', 'audit_rejected');
  // No action based solely on a reassuring message or uncertain extraction.
  if (audit?.status !== 'approved' || !validExtraction(audit.data)) {
    return finish('review_required', 'audit_inconclusive');
  }
  if (!MUNICIPALITIES.has(audit.data.municipalityRef)) {
    return finish('review_required', 'municipality_unrecognized');
  }
  // Contract: claimIdentity is atomic. In real storage use a UNIQUE constraint.
  if (!store.claimIdentity(audit.data.identityRef, record)) {
    return finish('duplicate', 'identity_already_claimed');
  }
  store.saveFields(record, { municipalityRef: audit.data.municipalityRef });
  store.transition(record, 'extracted', 'fields_validated');
  if (!register) return finish('completed', 'registration_not_requested');

  store.transition(record, 'registering', 'erp_requested');
  try {
    const result = await erp.register({ identityRef: audit.data.identityRef, requestRef });
    if (result?.status === 'registered' &&
        typeof result.registrationRef === 'string' &&
        /^DEMO-ERP-\d{3}$/.test(result.registrationRef)) {
      return finish('completed', 'erp_confirmed');
    }
    if (result?.status === 'not_registered') return finish('review_required', 'erp_explicit_failure');
  } catch {
    // Timeout may happen after a successful write. Never blindly retry.
  }
  return finish('review_required', 'erp_outcome_unknown');
}
