import test from 'node:test';
import assert from 'node:assert/strict';
import { processDocument } from '../src/pipeline.js';
import { createStore, syntheticFile, approvedAudit, mockErp } from '../src/mocks.js';

function fixture({ audit = approvedAudit(), erpOutcome } = {}) {
  const store = createStore();
  const erp = mockErp(erpOutcome);
  let audits = 0;
  const auditor = async () => {
    audits++;
    if (audit instanceof Error) throw audit;
    return audit;
  };
  let requests = 0;
  return {
    get audits() { return audits; }, erp,
    run: (overrides = {}) => processDocument({
      requestRef: `DEMO-REQ-${String(++requests).padStart(3, '0')}`,
      file: syntheticFile(), register: true, ...overrides,
    }, { store, auditor, erp }),
  };
}

test('flag de registro deve ser um booleano explícito', async () => {
  const f = fixture();
  assert.equal((await f.run({ register: 'false' })).events.at(-1), 'invalid_registration_flag');
  assert.equal(f.audits, 0);
  assert.equal(f.erp.calls, 0);
});
test('arquivo inválido é rejeitado antes da auditoria', async () => {
  const f = fixture();
  const r = await f.run({ file: { mimeType: 'application/pdf', bytes: Buffer.from('invalid') } });
  assert.equal(r.status, 'rejected');
  assert.equal(f.audits, 0);
  assert.equal(f.erp.calls, 0);
});
test('limite de tamanho impede processamento', async () => {
  const f = fixture();
  const bytes = Buffer.concat([Buffer.from('%PDF-'), Buffer.alloc(65536)]);
  assert.equal((await f.run({ file: { mimeType: 'application/pdf', bytes } })).status, 'rejected');
  assert.equal(f.audits, 0);
});
test('auditoria rejeita documento e não chama ERP', async () => {
  const f = fixture({ audit: { status: 'rejected' } });
  assert.equal((await f.run()).status, 'rejected');
  assert.equal(f.erp.calls, 0);
});
test('extração ambígua exige revisão humana', async () => {
  const f = fixture({ audit: { status: 'approved', data: {} } });
  assert.equal((await f.run()).status, 'review_required');
  assert.equal(f.erp.calls, 0);
});
test('erro do auditor exige revisão', async () => {
  const f = fixture({ audit: new Error('mock timeout') });
  const r = await f.run();
  assert.equal(r.events.at(-1), 'audit_error');
  assert.equal(f.erp.calls, 0);
});
test('município sintético não reconhecido bloqueia registro', async () => {
  const f = fixture({ audit: approvedAudit('DEMO-ID-001', 'DEMO-MUN-99') });
  assert.equal((await f.run()).events.at(-1), 'municipality_unrecognized');
  assert.equal(f.erp.calls, 0);
});
test('registro opcional pode ser desativado', async () => {
  const f = fixture();
  const r = await f.run({ register: false });
  assert.equal(r.status, 'completed');
  assert.equal(f.erp.calls, 0);
  assert.equal(r.events.at(-1), 'registration_not_requested');
});
test('registro confirmado conclui e mantém trilha de eventos', async () => {
  const f = fixture();
  const r = await f.run();
  assert.equal(r.status, 'completed');
  assert.equal(f.erp.calls, 1);
  assert.deepEqual(r.events, ['received', 'file_validated', 'fields_validated', 'erp_requested', 'erp_confirmed']);
  assert.equal(Object.hasOwn(r, 'file'), false);
  assert.equal(r.municipalityRef, 'DEMO-MUN-01');
});
test('identidade duplicada não provoca segundo registro', async () => {
  const f = fixture();
  await f.run();
  assert.equal((await f.run()).status, 'duplicate');
  assert.equal(f.erp.calls, 1);
});
test('duas requisições concorrentes com mesma identidade só registram uma', async () => {
  const f = fixture();
  const outcomes = await Promise.all([f.run(), f.run()]);
  assert.deepEqual(outcomes.map(r => r.status).sort(), ['completed', 'duplicate']);
  assert.equal(f.erp.calls, 1);
});
test('sucesso sem referência válida não é aceito como registro', async () => {
  const f = fixture({ erpOutcome: { status: 'registered', registrationRef: '' } });
  const r = await f.run();
  assert.equal(r.status, 'review_required');
  assert.equal(r.events.at(-1), 'erp_outcome_unknown');
  assert.equal(f.erp.calls, 1);
  assert.equal((await f.run()).status, 'duplicate');
  assert.equal(f.erp.calls, 1);
});
test('falha explícita fica registrada para revisão', async () => {
  const f = fixture({ erpOutcome: { status: 'not_registered' } });
  assert.equal((await f.run()).events.at(-1), 'erp_explicit_failure');
  assert.equal(f.erp.calls, 1);
});
test('timeout mantém identidade reservada e impede reenvio cego', async () => {
  const f = fixture({ erpOutcome: new Error('mock timeout') });
  assert.equal((await f.run()).events.at(-1), 'erp_outcome_unknown');
  assert.equal((await f.run()).status, 'duplicate');
  assert.equal(f.erp.calls, 1);
});
