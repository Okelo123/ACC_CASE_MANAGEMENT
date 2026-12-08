-- Advocates Complaints Commission (ACC) — Republic of Kenya
-- Relational PostgreSQL / Supabase Production Schema (Cap 16 & DPA 2019 Ready)

CREATE TABLE IF NOT EXISTS advocates (
  id TEXT PRIMARY KEY,
  lsk_p_number TEXT UNIQUE,
  full_name TEXT NOT NULL,
  firm_name TEXT NOT NULL,
  county TEXT NOT NULL,
  pc_status TEXT NOT NULL CHECK (pc_status IN ('active', 'inactive', 'struck_off', 'unregistered_suspect')),
  admission_year INTEGER NOT NULL DEFAULT 0,
  risk_score NUMERIC(4, 2) NOT NULL DEFAULT 0.00,
  active_complaints INTEGER NOT NULL DEFAULT 0,
  resolved_complaints INTEGER NOT NULL DEFAULT 0,
  adt_pending_count INTEGER NOT NULL DEFAULT 0,
  good_standing_eligible TEXT NOT NULL CHECK (good_standing_eligible IN ('eligible', 'hold_inquiry', 'ineligible')),
  good_standing_note TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_advocates_lsk ON advocates (lsk_p_number);
CREATE INDEX IF NOT EXISTS idx_advocates_status ON advocates (pc_status);

CREATE TABLE IF NOT EXISTS cases (
  id TEXT PRIMARY KEY,
  file_ref_no TEXT NOT NULL UNIQUE,
  tracking_code TEXT NOT NULL UNIQUE,
  complainant_name TEXT NOT NULL,
  complainant_phone TEXT NOT NULL,
  complainant_id_number TEXT NOT NULL,
  complainant_postal_address TEXT,
  county TEXT NOT NULL,
  sub_county TEXT,
  advocate_id TEXT REFERENCES advocates(id) ON DELETE SET NULL,
  respondent_name_raw TEXT NOT NULL,
  respondent_lsk_raw TEXT,
  respondent_pc_status TEXT NOT NULL,
  respondent_category TEXT NOT NULL CHECK (respondent_category IN ('private_advocate', 'judicial_officer', 'court_staff', 'state_counsel')),
  complaint_text TEXT NOT NULL,
  language TEXT NOT NULL CHECK (language IN ('en', 'sw')),
  status TEXT NOT NULL CHECK (
    status IN (
      'RECEIVED',
      'UNDER_REVIEW',
      'AWAITING_ADVOCATE_RESPONSE',
      'IHADR_MEDIATION',
      'PROSECUTION_ADT',
      'ADT_HEARING_AND_COMPLIANCE',
      'REJECTED_CLOSED',
      'RESOLVED'
    )
  ),
  recommended_track TEXT NOT NULL CHECK (
    recommended_track IN (
      'REJECT_OR_REDIRECT',
      'ADR_RECONCILIATION',
      'INVESTIGATION_TO_ADT',
      'PENDING_MANUAL_REVIEW'
    )
  ),
  officer_assigned_track TEXT,
  is_third_party_filing BOOLEAN NOT NULL DEFAULT FALSE,
  third_party_relation TEXT,
  authorization_letter_attached BOOLEAN NOT NULL DEFAULT FALSE,
  matter_category TEXT NOT NULL CHECK (matter_category IN ('general', 'succession', 'road_accident', 'conveyancing', 'other')),
  prior_written_complaint BOOLEAN NOT NULL DEFAULT FALSE,
  advocate_sued_for_fees TEXT NOT NULL CHECK (advocate_sued_for_fees IN ('yes', 'no', 'unknown')),
  fee_dispute_only_amount BOOLEAN NOT NULL DEFAULT FALSE,
  new_advocate_contact_consent BOOLEAN NOT NULL DEFAULT FALSE,
  desired_remedies JSONB NOT NULL DEFAULT '[]'::jsonb,
  structured_matter_details JSONB NOT NULL DEFAULT '{}'::jsonb,
  declaration_signed_at TIMESTAMPTZ NOT NULL,
  declaration_signature TEXT NOT NULL,
  adt_cause_number TEXT,
  adt_plea_hearing_date DATE,
  adt_compliance_status TEXT,
  advocate_response_due_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_cases_tracking ON cases (tracking_code);
CREATE INDEX IF NOT EXISTS idx_cases_status ON cases (status);
CREATE INDEX IF NOT EXISTS idx_cases_advocate ON cases (advocate_id);

CREATE TABLE IF NOT EXISTS evidence_files (
  id TEXT PRIMARY KEY,
  case_id TEXT NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
  doc_type TEXT NOT NULL,
  file_name TEXT NOT NULL,
  file_size_kb INTEGER NOT NULL,
  ocr_text_raw TEXT NOT NULL,
  is_verified BOOLEAN NOT NULL DEFAULT FALSE,
  uploaded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_evidence_case ON evidence_files (case_id);

CREATE TABLE IF NOT EXISTS case_assessments (
  case_id TEXT PRIMARY KEY REFERENCES cases(id) ON DELETE CASCADE,
  recommended_track TEXT NOT NULL,
  confidence NUMERIC(4, 2) NOT NULL,
  jurisdiction_valid BOOLEAN NOT NULL,
  redirect_institution TEXT,
  summary_en TEXT NOT NULL,
  summary_sw TEXT NOT NULL,
  misconduct_categories JSONB NOT NULL DEFAULT '[]'::jsonb,
  soppec_codes JSONB NOT NULL DEFAULT '[]'::jsonb,
  fee_dispute_route TEXT NOT NULL,
  extracted_entities JSONB NOT NULL DEFAULT '{}'::jsonb,
  missing_docs JSONB NOT NULL DEFAULT '[]'::jsonb,
  cited_statutes JSONB NOT NULL DEFAULT '[]'::jsonb,
  assessment_engine TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id TEXT PRIMARY KEY,
  case_id TEXT NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
  actor_name TEXT NOT NULL,
  actor_role TEXT NOT NULL,
  action TEXT NOT NULL,
  previous_state TEXT,
  new_state TEXT NOT NULL,
  override_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_case ON audit_logs (case_id);

CREATE TABLE IF NOT EXISTS sms_dispatches (
  id TEXT PRIMARY KEY,
  case_id TEXT NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
  channel TEXT NOT NULL CHECK (channel IN ('SMS', 'WhatsApp')),
  recipient_masked TEXT NOT NULL,
  message_en TEXT NOT NULL,
  message_sw TEXT NOT NULL,
  sent_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_sms_case ON sms_dispatches (case_id);
