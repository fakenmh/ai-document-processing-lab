// All records, identifiers and tools are entirely fictional and local.
export function createStore() {
  const identities = new Set();
  const records = new Map();
  return {
    create(ref) {
      if (typeof ref !== 'string' || !/^DEMO-REQ-\d{3}$/.test(ref)) {
        throw new Error('Invalid synthetic request reference');
      }
      if (records.has(ref)) throw new Error('Duplicate request reference');
      const row = { requestRef: ref, status: 'received', events: ['received'] };
      records.set(ref, row);
      return row;
    },
    transition(record, status, event) {
      record.status = status;
      record.events.push(event);
    },
    claimIdentity(ref, record) {
      if (identities.has(ref)) return false;
      identities.add(ref);
      record.identityRef = ref;
      return true;
    },
    saveFields(record, { municipalityRef }) { record.municipalityRef = municipalityRef; },
    snapshot(record) { return structuredClone(record); },
  };
}

// Minimal fake header for a test fixture, NOT an actual parseable PDF.
export function syntheticFile() {
  return { mimeType: 'application/pdf', bytes: Buffer.from('%PDF-FAKE TEST FIXTURE') };
}

export function approvedAudit(identityRef = 'DEMO-ID-001', municipalityRef = 'DEMO-MUN-01') {
  return { status: 'approved', data: { identityRef, municipalityRef } };
}

export function mockErp(outcome = { status: 'registered', registrationRef: 'DEMO-ERP-001' }) {
  let calls = 0;
  return {
    get calls() { return calls; },
    async register() {
      calls++;
      if (outcome instanceof Error) throw outcome;
      return outcome;
    },
  };
}
