import { Language } from '../types/acc';

export interface DictionaryContent {
  institutionName: string;
  ministryLine: string;
  registryAddress: string;
  registryPhone: string;
  registryEmail: string;
  nav: {
    home: string;
    file: string;
    track: string;
    officer: string;
    analytics: string;
    lodgeCta: string;
  };
  ribbon: {
    serviceBadge: string;
    roleLabel: string;
    roles: {
      complainant: string;
      state_counsel: string;
      ihadr_mediator: string;
      prosecutor: string;
      admin: string;
    };
  };
  home: {
    kicker: string;
    heroTitle: string;
    heroSubtitle: string;
    lodgeButton: string;
    trackPlaceholder: string;
    trackButton: string;
    verifyTitle: string;
    verifySubtitle: string;
    verifyPlaceholder: string;
    verifyButton: string;
    samplePrompt: string;
    downloadsTitle: string;
    downloadsSubtitle: string;
    downloadEn: string;
    downloadSw: string;
    exclusionsTitle: string;
    exclusionsList: string[];
    checklistTitle: string;
    checklistItems: string[];
    procedureTitle: string;
    procedureSubtitle: string;
    procedureStages: {
      stage: string;
      title: string;
      summary: string;
      steps: string[];
    }[];
  };
  statusLabels: {
    active: string;
    inactive: string;
    struck_off: string;
    unregistered_suspect: string;
  };
  intake: {
    title: string;
    subtitle: string;
    steps: string[];
    step1Title: string;
    step2Title: string;
    step3Title: string;
    step4Title: string;
    remediesTitle: string;
    remedies: { id: string; label: string }[];
    declarationTitle: string;
    declarationText: string;
    signatureLabel: string;
    submitButton: string;
  };
  tracker: {
    title: string;
    subtitle: string;
    stages: string[];
    smsTitle: string;
    missingTitle: string;
    printForm: string;
  };
  footer: {
    mandate: string;
    privacy: string;
    copyright: string;
  };
}

export const DICTIONARY: Record<Language, DictionaryContent> = {
  en: {
    institutionName: 'Advocates Complaints Commission',
    ministryLine: 'Office of the Attorney General & Department of Justice · Republic of Kenya',
    registryAddress: 'Co-operative Bank House, 20th Floor, Haile Selassie Avenue, P.O. Box 48048–00100, Nairobi',
    registryPhone: 'Tel. +254-20-2224029, 251915',
    registryEmail: 'acc@ag.go.ke',
    nav: {
      home: 'Overview',
      file: 'Lodge Complaint',
      track: 'Track File',
      officer: 'Division Queue',
      analytics: 'Integrity Hub',
      lodgeCta: 'Lodge Complaint',
    },
    ribbon: {
      serviceBadge: 'Co-operative Bank House, 20th Fl · acc@ag.go.ke · Services Free of Charge (Cap 16)',
      roleLabel: 'Portal View',
      roles: {
        complainant: 'Citizen',
        state_counsel: 'State Counsel',
        ihadr_mediator: 'IHADR Mediator',
        prosecutor: 'ADT Prosecutor',
        admin: 'Leadership',
      },
    },
    home: {
      kicker: 'Section 53(1) Advocates Act (Cap 16) · Free Statutory Service',
      heroTitle: 'Accountable Legal Practice. Statutory Redress at Zero Cost.',
      heroSubtitle:
        'Verify Law Society of Kenya Practicing Certificate standing, submit the bilingual Help Form with supporting evidence, and follow every milestone from Registry intake through Review & Investigation, IHADR reconciliation, or Advocates Disciplinary Tribunal prosecution.',
      lodgeButton: 'Lodge a Complaint',
      trackPlaceholder: 'Tracking or File Ref (e.g. ACC-TRK-8841)',
      trackButton: 'Track Case',
      verifyTitle: 'Verify an Advocate’s LSK Standing',
      verifySubtitle:
        'Confirm whether a practitioner holds an active Practicing Certificate before paying fees or lodging a complaint.',
      verifyPlaceholder: 'Search full name or LSK No. (e.g. P.105/7412/14)',
      verifyButton: 'Verify',
      samplePrompt: 'Quick check:',
      downloadsTitle: 'Official ACC Help Forms & Mandate Boundaries',
      downloadsSubtitle:
        'All Commission services are strictly free of charge. Submit digitally via the guided portal or download the official Help Form below.',
      downloadEn: 'Download Help Form (English PDF)',
      downloadSw: 'Download Help Form (Kiswahili PDF)',
      exclusionsTitle: 'Complaints Not Handled by ACC',
      exclusionsList: [
        'A State Counsel acting in public office (redirected to PSC / ODPP)',
        'Court Staff, Judges, or Magistrates (redirected to Judicial Service Commission)',
        'Matters where the advocate has already sued you in court for unpaid legal fees (Item 11(i))',
      ],
      checklistTitle: 'Supporting Copies to Attach Where Necessary',
      checklistItems: [
        'National ID, Passport, or other Identification document',
        'Signed Authorization Letter (mandatory when lodging on behalf of another)',
        'Instruction notes and contractual agreements',
        'Proof of payment (receipts, M-Pesa statement, bank statement, cheques)',
        'Correspondence with advocate (letters, emails, messages)',
        'Police abstract, Title documents, and Court documents',
      ],
      procedureTitle: 'Statutory Procedure from Registry to Tribunal Compliance',
      procedureSubtitle:
        'Upon receipt, every complaint receives a File Reference Number and Tracking Number and enters Review & Investigation.',
      procedureStages: [
        {
          stage: '01. Lodging & Allocation',
          title: 'Help Form, Authorization & Registry Reference',
          summary:
            'Completed and signed Help Form (English or Kiswahili) plus supporting copies are logged free of charge and assigned a File Reference Number and Tracking Number.',
          steps: [
            'Third-party filings require a signed written authorization letter.',
            'Copies only should be provided; received documents become Commission property.',
            'File opens and routes to Review & Investigation Division State Counsel.',
          ],
        },
        {
          stage: '02. Review & Investigation Stage',
          title: 'Merit Screening, Advocate Explanation & Division Routing',
          summary:
            'State Counsel evaluates the complaint against Cap 16 and LSK Standards (SOPPEC 1–12) under Fair Administrative Action safeguards.',
          steps: [
            'If particulars do not constitute misconduct, file is rejected, closed, and complainant notified.',
            'Where evidence supports misconduct, ACC writes to the advocate seeking an explanation.',
            'Established misconduct forwards to IHADR Division (reconciliation) or Prosecution Division.',
          ],
        },
        {
          stage: '03. Prosecution Stage',
          title: 'Affidavit of Charge, ADT Hearing & Sentence Compliance',
          summary:
            'Prosecution Counsel drafts formal charges and represents the complainant before the Advocates Disciplinary Committee / Tribunal (ADT).',
          steps: [
            'Affidavit of Charge drafted and filed at the Advocates Disciplinary Tribunal.',
            'Disciplinary Cause Number assigned and listed for plea taking upon prima facie case.',
            'Following hearing and judgment, ACC monitors full compliance with Tribunal orders.',
          ],
        },
      ],
    },
    statusLabels: {
      active: 'Active Practicing Certificate',
      inactive: 'Inactive / No Current PC',
      struck_off: 'Struck Off the Roll',
      unregistered_suspect: 'Unregistered Suspect (Masquerader Alert)',
    },
    intake: {
      title: 'Digital ACC Help Form — Guided Complaint Intake',
      subtitle:
        'Unified English & Kiswahili statutory filing (Co-operative Bank House Registry · Free of Charge)',
      steps: [
        '1. Jurisdiction & Admissibility',
        '2. Respondent & Section Four',
        '3. Evidence & Remedies (Sec. 6)',
        '4. Help Form Preview & TAMKO',
      ],
      step1Title: 'Jurisdiction, Respondent Type & Admissibility Gate',
      step2Title: 'Personal Details, Respondent Identification & Conditional Matter Details',
      step3Title: 'Supporting Copies (9 Categories), DPA 2019 Masking & Section Six Remedies',
      step4Title: 'Auto-Filled Official Help Form & Statutory Declaration',
      remediesTitle: 'Section Six: What You Would Like Done to Put Things Right',
      remedies: [
        { id: 'return_docs', label: 'Have my documents / title deeds / client file returned to me' },
        { id: 'refund_account', label: 'Full accounting and refund of withheld client funds' },
        { id: 'written_apology', label: 'Receive a formal written apology from the advocate' },
        { id: 'explanation_update', label: 'Improve communication & receive written explanation of service' },
        { id: 'fee_resolution', label: 'Resolve my dispute about fees / receive written fee breakdown' },
        { id: 'disciplinary_action', label: 'Resolve dispute through formal disciplinary investigation & ADT action' },
      ],
      declarationTitle: 'Declaration & Disclosure Consent (Page 7)',
      declarationText:
        'I declare that the information I have provided above is true and accurate to the best of my knowledge. I understand that knowingly giving false information to the Advocates Complaints Commission is an offence under Kenyan law, and that all information and supporting copies I submit can be disclosed to the respondent advocate for formal statutory response.',
      signatureLabel: 'Type Full Legal Name as Electronic Signature',
      submitButton: 'Register Complaint & Issue File Reference',
    },
    tracker: {
      title: 'Live Statutory Case Tracker',
      subtitle: 'Real-time Registry, Review & Investigation, IHADR, and ADT compliance milestones',
      stages: [
        'Received (Registry)',
        'Review & Investigation',
        'IHADR / ADT Prosecution',
        'Hearing & Judgment',
        'Compliance & Resolved',
      ],
      smsTitle: 'Citizen Notification Dispatch Log (SMS / WhatsApp)',
      missingTitle: 'Outstanding Copies / Clarification Requests',
      printForm: 'View Printable Help Form',
    },
    footer: {
      mandate: 'Advocates Complaints Commission · Office of the Attorney General & Department of Justice',
      privacy: 'Protected under the Data Protection Act, 2019 · Fair Administrative Action Act, 2015',
      copyright: 'Co-operative Bank House, 20th Floor, Haile Selassie Ave · P.O. Box 48048–00100, Nairobi · acc@ag.go.ke',
    },
  },
  sw: {
    institutionName: 'Tume ya Malalamishi Dhidi ya Mawakili (ACC)',
    ministryLine: 'Ofisi ya Mwanasheria Mkuu na Idara ya Haki · Jamhuri ya Kenya',
    registryAddress: 'Co-operative Bank House, Ghorofa ya 20, Haile Selassie Ave, S.L.P. 48048–00100, Nairobi',
    registryPhone: 'Simu: +254-20-2224029, 251915',
    registryEmail: 'acc@ag.go.ke',
    nav: {
      home: 'Muhtasari',
      file: 'Wasilisha Malalamishi',
      track: 'Fuatilia Kesi',
      officer: 'Foleni ya Maafisa',
      analytics: 'Uadilifu na Takwimu',
      lodgeCta: 'Wasilisha Malalamishi',
    },
    ribbon: {
      serviceBadge: 'Co-operative Bank House, Ghorofa 20 · acc@ag.go.ke · Huduma Bila Malipo (Cap 16)',
      roleLabel: 'Mwonekano',
      roles: {
        complainant: 'Mwananchi',
        state_counsel: 'Wakili wa Serikali',
        ihadr_mediator: 'Mpatanishi (IHADR)',
        prosecutor: 'Mwendesha Mashtaka (ADT)',
        admin: 'Uongozi',
      },
    },
    home: {
      kicker: 'Kifungu cha 53(1) Sheria ya Mawakili (Cap 16) · Huduma Bila Malipo',
      heroTitle: 'Uwajibikaji katika Uwakili. Haki ya Bure Kisheria kwa Kila Mwananchi.',
      heroSubtitle:
        'Hakikisha iwapo wakili ana Cheti Halali cha Kuhudumu cha LSK, jaza Fomu ya Msaada kwa Kiswahili au Kiingereza pamoja na nakala za ushahidi, na ufuatilie kila hatua kuanzia Usajili, Uchunguzi, Usuluhishi (IHADR) hadi Mahakama ya Nidhamu (ADT).',
      lodgeButton: 'Wasilisha Malalamishi',
      trackPlaceholder: 'Nambari ya Ufuatiliaji (mf. ACC-TRK-8841)',
      trackButton: 'Fuatilia Kesi',
      verifyTitle: 'Thibitisha Usajili wa Wakili (LSK)',
      verifySubtitle:
        'Angalia sajili ya LSK kubaini mawakili walio na leseni hai, wasio na cheti cha sasa, waliofutwa kazini, au matapeli.',
      verifyPlaceholder: 'Jina kamili au Nambari ya P.105 (mf. P.105/7412/14)',
      verifyButton: 'Thibitisha',
      samplePrompt: 'Mifano:',
      downloadsTitle: 'Pakua Fomu Rasmi za Msaada na Mipaka ya Mamlaka',
      downloadsSubtitle:
        'Huduma zote za Tume ni bila malipo. Wasilisha mtandaoni au pakua Fomu rasmi ya Msaada hapa chini.',
      downloadEn: 'Pakua Fomu ya Msaada (English PDF)',
      downloadSw: 'Pakua Fomu ya Msaada (Kiswahili PDF)',
      exclusionsTitle: 'Malalamiko Yasiyoshughulikiwa na ACC',
      exclusionsList: [
        'Wakili wa Serikali (State Counsel) akitekeleza majukumu ya umma (huelekezwa PSC / ODPP)',
        'Wafanyakazi wa Mahakama, Majaji, au Mahakimu (huelekezwa Tume ya JSC)',
        'Kesi ambapo wakili tayari amekushtaki mahakamani kudai ada ya uwakili (Kipengele 11(i))',
      ],
      checklistTitle: 'Nakala Muhimu za Kuambatanisha Inapohitajika',
      checklistItems: [
        'Kitambulisho cha Taifa, Pasipoti, au hati nyingine ya utambulisho',
        'Barua ya Idhini iliyosainiwa (lazima unapowasilisha kwa niaba ya mtu mwingine)',
        'Maelezo ya maagizo (instruction notes) na mikataba ya makubaliano',
        'Ushahidi wa malipo (risiti, taarifa ya M-Pesa, taarifa ya benki, hundi)',
        'Mawasiliano na wakili (barua, barua pepe, ujumbe)',
        'Nakala ya polisi (Police abstract), hati miliki, na nyaraka za mahakama',
      ],
      procedureTitle: 'Utaratibu wa Kisheria Kuanzia Usajili Hadi Utekelezaji wa ADT',
      procedureSubtitle:
        'Baada ya kupokelewa, kila malalamiko hupewa Nambari ya Jalada na Nambari ya Ufuatiliaji na kuingia Idara ya Ukaguzi na Uchunguzi.',
      procedureStages: [
        {
          stage: '01. Uwasilishaji na Usajili',
          title: 'Fomu ya Msaada, Idhini na Nambari ya Kumbukumbu',
          summary:
            'Fomu ya Msaada iliyojazwa na kusainiwa pamoja na nakala za ushahidi hupokewa bila malipo na kupewa Nambari ya Jalada na Ufuatiliaji.',
          steps: [
            'Kuwasilisha kwa niaba ya mtu mwingine kunahitaji barua ya idhini iliyosainiwa.',
            'Tuma nakala tu; nyaraka zinazopokelewa hubaki kuwa mali ya Tume.',
            'Jalada hufunguliwa na kupelekwa kwa Wakili wa Serikali wa Idara ya Uchunguzi.',
          ],
        },
        {
          stage: '02. Hatua ya Ukaguzi na Uchunguzi',
          title: 'Tathmini ya Ushahidi, Majibu ya Wakili na Mgawanyo',
          summary:
            'Wakili wa Serikali hukagua malalamiko chini ya Sheria ya Mawakili (Cap 16) na Kanuni za LSK (SOPPEC 1–12).',
          steps: [
            'Iwapo hakuna kosa la kinidhamu, malalamiko hukataliwa, jalada hufungwa na mlalamikaji huarifiwa.',
            'Ushahidi ukitosha, Tume humwandikia wakili kuomba maelezo rasmi.',
            'Makosa yakithibitika, jalada hupelekwa Idara ya Usuluhishi (IHADR) au Idara ya Mashtaka.',
          ],
        },
        {
          stage: '03. Hatua ya Mashtaka (ADT)',
          title: 'Hati ya Mashtaka, Usikilizwaji na Utekelezaji wa Amri',
          summary:
            'Mwendesha Mashtaka wa ACC huandaa Hati ya Mashtaka (Affidavit of Charge) na kuwasilisha mbele ya Mahakama ya Nidhamu (ADT).',
          steps: [
            'Hati ya Mashtaka huwasilishwa ADT na kupewa Nambari ya Kesi ya Kinidhamu.',
            'Kesi hupangwa kwa usikilizwaji baada ya kesi ya msingi kuthibitika.',
            'Baada ya hukumu, Tume hufuatilia utekelezaji kamili wa amri na adhabu za ADT.',
          ],
        },
      ],
    },
    statusLabels: {
      active: 'Cheti cha Kuhudumu Hai',
      inactive: 'Hana Cheti cha Mwaka Huu',
      struck_off: 'Amefutwa Kwenye Sajili (Struck Off)',
      unregistered_suspect: 'Hajasajiliwa (Tahadhari ya Tapeli)',
    },
    intake: {
      title: 'Fomu ya Kidijitali ya Msaada (ACC) — Hatua ya Usajili',
      subtitle:
        'Mfumo mmoja wa Kiswahili na Kiingereza (Ofisi ya Co-operative Bank House · Huduma Bila Malipo)',
      steps: [
        '1. Mamlaka na Kukubalika',
        '2. Wakili na Sehemu ya Nne',
        '3. Ushahidi na Suluhu (Sehemu 6)',
        '4. Hakiki Fomu na TAMKO',
      ],
      step1Title: 'Ukaguzi wa Mamlaka ya Tume na Masharti ya Kipengele 11(i)',
      step2Title: 'Maelezo Binafsi, Utambuzi wa Wakili na Maelezo ya Kesi (Sehemu ya Nne)',
      step3Title: 'Nakala za Ushahidi (Aina 9), Ulinzi wa Data (DPA 2019) na Suluhu (Sehemu ya Sita)',
      step4Title: 'Hakiki Fomu Rasmi ya ACC na Tamko la Kisheria (Ukurasa wa 7)',
      remediesTitle: 'Sehemu ya Sita (Kipengele 27): Ungependa Nini Kifanyike Kuweka Mambo Sawa?',
      remedies: [
        { id: 'return_docs', label: 'Kurejeshewa hati miliki, nyaraka halisi, au jalada la kesi' },
        { id: 'refund_account', label: 'Uhasibu kamili na kurejeshewa fedha za mteja zilizozuiliwa' },
        { id: 'written_apology', label: 'Kupokea barua rasmi ya kuomba radhi kutoka kwa wakili' },
        { id: 'explanation_update', label: 'Kuboresha mawasiliano na kupata maelezo ya maandishi ya huduma' },
        { id: 'fee_resolution', label: 'Utatuzi wa mgogoro wa ada ya uwakili / mchanganuo wa malipo' },
        { id: 'disciplinary_action', label: 'Uchunguzi wa kinidhamu na mashtaka mbele ya ADT inapobidi' },
      ],
      declarationTitle: 'TAMKO la Kisheria na Idhini ya Ufichuzi (Ukurasa wa 7)',
      declarationText:
        'Ninathibitisha kwamba maelezo yaliyotolewa hapo juu ni sahihi na kweli kwa ufahamu wangu, na kwamba naelewa kuwa naweza kupatikana na hatia ikipatikana kuwa habari hizo siyo za kweli. Ninatoa idhini kwa Tume kuwasilisha malalamishi haya na nakala zilizoambatanishwa kwa wakili mlalamikiwa kwa majibu rasmi.',
      signatureLabel: 'Andika Jina Lako Kamili Kama Sahihi ya Kielektroniki',
      submitButton: 'Sajili Malalamishi na Toa Nambari ya Jalada',
    },
    tracker: {
      title: 'Ufuatiliaji wa Kesi Moja kwa Moja',
      subtitle: 'Hatua za Usajili, Ukaguzi na Uchunguzi, Usuluhishi (IHADR), na Utekelezaji wa ADT',
      stages: [
        'Imepokewa (Usajili)',
        'Ukaguzi na Uchunguzi',
        'IHADR / Mashtaka ADT',
        'Usikilizwaji na Hukumu',
        'Utekelezaji na Imekamilika',
      ],
      smsTitle: 'Kumbukumbu ya Arifa za Mwananchi (SMS / WhatsApp)',
      missingTitle: 'Nakala au Maelezo Yanayohitajika Kukamilisha Jalada',
      printForm: 'Tazama Fomu ya Kuchapisha',
    },
    footer: {
      mandate: 'Tume ya Malalamishi Dhidi ya Mawakili · Ofisi ya Mwanasheria Mkuu na Idara ya Haki',
      privacy: 'Inalindwa na Sheria ya Ulinzi wa Data 2019 · Fair Administrative Action Act 2015',
      copyright: 'Co-operative Bank House, Ghorofa ya 20 · S.L.P. 48048–00100, Nairobi · acc@ag.go.ke',
    },
  },
};
