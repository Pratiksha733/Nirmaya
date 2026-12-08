import assert from 'node:assert/strict';
import test from 'node:test';
import Appointment from '../src/models/Appointment.js';
import PatientNote from '../src/models/PatientNote.js';
import User from '../src/models/User.js';
import { generatePatientNoteSummary } from '../src/controllers/patientNoteController.js';
import { summarizePatientNotes } from '../src/services/aiSummaryService.js';

function createMockRes() {
  return {
    statusCode: 200,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };
}

test('summary provider receives only fictional clinical note text', async () => {
  const originalFetch = globalThis.fetch;
  const originalApiKey = process.env.OPENAI_API_KEY;
  const originalModel = process.env.OPENAI_MODEL;
  process.env.OPENAI_API_KEY = 'test-key';
  process.env.OPENAI_MODEL = 'test-model';
  let request;

  globalThis.fetch = async (url, options) => {
    request = { url, options, body: JSON.parse(options.body) };
    return {
      ok: true,
      async json() {
        return { choices: [{ message: { content: 'Fictional note summary.' } }] };
      },
    };
  };

  try {
    const result = await summarizePatientNotes(
      'Fictional Patient reports a mild headache. Contact fictional.patient@example.test or 555-867-5309.',
      {
        name: 'Fictional Patient',
        email: 'fictional.patient@example.test',
        phone: '+1 (555) 867-5309',
      }
    );

    assert.equal(result, 'Fictional note summary.');
    assert.match(request.url, /api\.openai\.com/);
    assert.equal(request.body.model, 'test-model');
    assert.equal(
      request.body.messages[1].content,
      '[REDACTED] reports a mild headache. Contact [REDACTED] or [REDACTED].'
    );
    assert.equal(JSON.stringify(request.body).includes('patientId'), false);
    assert.equal(
      request.body.messages[1].content.includes('fictional.patient@example.test'),
      false
    );
    assert.match(request.body.messages[0].content, /do not infer/i);
    assert.equal(request.options.headers.Authorization, 'Bearer test-key');
  } finally {
    globalThis.fetch = originalFetch;
    if (originalApiKey === undefined) delete process.env.OPENAI_API_KEY;
    else process.env.OPENAI_API_KEY = originalApiKey;
    if (originalModel === undefined) delete process.env.OPENAI_MODEL;
    else process.env.OPENAI_MODEL = originalModel;
  }
});

test('summary provider reports timeout with a safe error', async () => {
  const originalFetch = globalThis.fetch;
  const originalApiKey = process.env.OPENAI_API_KEY;
  process.env.OPENAI_API_KEY = 'test-key';

  globalThis.fetch = (_url, { signal }) =>
    new Promise((resolve, reject) => {
      signal.addEventListener('abort', () => {
        const error = new Error('aborted');
        error.name = 'AbortError';
        reject(error);
      });
    });

  try {
    await assert.rejects(
      summarizePatientNotes('Fictional patient note.'),
      (error) =>
        error.statusCode === 504 &&
        error.message === 'AI summarization timed out. Please try again.'
    );
  } finally {
    globalThis.fetch = originalFetch;
    if (originalApiKey === undefined) delete process.env.OPENAI_API_KEY;
    else process.env.OPENAI_API_KEY = originalApiKey;
  }
});

test('summary provider fails safely when no backend API key is configured', async () => {
  const originalApiKey = process.env.OPENAI_API_KEY;
  delete process.env.OPENAI_API_KEY;

  try {
    await assert.rejects(
      summarizePatientNotes('Fictional patient note.'),
      (error) =>
        error.statusCode === 503 &&
        error.message === 'AI summarization is not configured.'
    );
  } finally {
    if (originalApiKey !== undefined) process.env.OPENAI_API_KEY = originalApiKey;
  }
});

test('summary endpoint stores and labels the generated summary on the note', async () => {
  const originalFindById = PatientNote.findById;
  const originalAppointmentFindById = Appointment.findById;
  const originalUserFindById = User.findById;
  const originalFetch = globalThis.fetch;
  const originalApiKey = process.env.OPENAI_API_KEY;
  const note = {
    clinicalNotes: 'Fictional patient reports a mild headache for two days.',
    appointmentId: '507f1f77bcf86cd799439022',
    patientId: '507f1f77bcf86cd799439099',
    aiSummary: '',
    async save() {
      this.saved = true;
    },
  };
  PatientNote.findById = async () => note;
  Appointment.findById = async () => ({
    doctorId: '507f1f77bcf86cd799439033',
    hospitalId: '507f1f77bcf86cd799439044',
  });
  User.findById = () => ({
    select: async () => ({
      name: 'Fictional Patient',
      email: 'fictional.patient@example.test',
      phone: '555-867-5309',
    }),
  });
  globalThis.fetch = async () => ({
    ok: true,
    async json() {
      return { choices: [{ message: { content: 'Fictional note summary.' } }] };
    },
  });
  process.env.OPENAI_API_KEY = 'test-key';

  try {
    const req = {
      params: { noteId: '507f1f77bcf86cd799439011' },
      user: {
        _id: '507f1f77bcf86cd799439055',
        role: 'doctor',
        doctorId: '507f1f77bcf86cd799439033',
      },
    };
    const res = createMockRes();
    let capturedError = null;

    await generatePatientNoteSummary(req, res, (error) => {
      capturedError = error;
    });

    assert.equal(capturedError, null);
    assert.equal(res.statusCode, 200);
    assert.equal(note.saved, true);
    assert.equal(
      note.aiSummary,
      'AI-generated summary - requires review by a qualified clinician.\n\nFictional note summary.'
    );
    assert.equal(res.body.aiSummary, note.aiSummary);
  } finally {
    PatientNote.findById = originalFindById;
    Appointment.findById = originalAppointmentFindById;
    User.findById = originalUserFindById;
    globalThis.fetch = originalFetch;
    if (originalApiKey === undefined) delete process.env.OPENAI_API_KEY;
    else process.env.OPENAI_API_KEY = originalApiKey;
  }
});
