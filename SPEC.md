# MASTER BUILD SPECIFICATION: LÊ AÍ ("Read This")

You are building **Lê AÍ**, a free ($0), mobile-first web application for residents of Perus (São Paulo, Brazil) to photograph contracts, credit card offers, utility bills, or shutoff notices and receive plain-Portuguese **legal orientation** backed by live Brazilian public data and verified sources.

**CRITICAL PRODUCT IDENTITY:**
- **Name:** Lê AÍ
- **Tagline:** "Entenda seus direitos. Proteja seu lar."
- **Team:** Team K-MAP
- **Language:** All user-facing UI, explanations, glossaries, labels, disclaimers, and audio playback MUST be in warm, accessible, everyday Brazilian Portuguese (`pt-BR`) suitable for residents of São Paulo / Perus—avoid stiff corporate or academic legalese.
- **Zero-Cost Constraint:** The entire application MUST run for **$0** (Vercel Hobby tier + Google AI Studio free Gemini API tier + open no-key Brazilian government APIs + bundled local JSON files + browser-native TTS). Do NOT add paid databases, paid OCR services, or paid APIs.

---

## 1. NON-NEGOTIABLE GUARDRAILS (DO NOT VIOLATE)

1. **NOT AN AI LAWYER (MANDATORY DISCLAIMER GATE):**
   - Before a user can access ANY feature of the app, display a blocking onboarding modal (`DisclaimerGate.tsx`) requiring them to explicitly check a box and tap **"Entendi e concordo"** agreeing that:
     - *Lê AÍ não é um advogado e não fornece aconselhamento jurídico oficial.*
     - *As análises são apenas orientação informativa para ajudar você a entender documentos e procurar ajuda qualificada.*
   - Persist consent in `localStorage` (`le_ai_disclaimer_accepted_v1`), and keep a persistent subtle footer reminder on every result screen.

2. **AVOID LEGAL CONCLUSIONS ("WORTH REVIEWING" FRAMING):**
   - NEVER output legal verdicts like *"Este contrato é ilegal"*, *"Esta cláusula é nula"*, or *"Você vai ganhar na justiça"*.
   - ALWAYS label flagged clauses as **"Vale revisar com atenção"** (Worth reviewing) or **"Ponto de atenção"**, cite the specific source, explain the practical financial/housing impact in plain Portuguese, and direct complex or high-attention cases to **Defensoria Pública SP**, **Procon-SP**, or an OAB-registered lawyer.

3. **STRICT SEPARATION OF SOURCES (3 DISTINCT BUCKETS):**
   - Both the TypeScript types and the UI MUST visually and structurally separate sources into three distinct categories:
     1. **`legislation`** (*Legislação*): e.g., CDC (Lei 8.078/1990), Código Civil (Lei 10.406/2002), Lei do Inquilinato (Lei 8.245/1991).
     2. **`official_guidance`** (*Orientação Oficial*): e.g., ANEEL REN 1.000/2021, Procon-SP guidelines, Defensoria Pública SP guidance.
     3. **`consumer_complaints`** (*Reclamações de Consumidores*): Consumidor.gov.br / Procon-SP public complaint statistics.
   - ALWAYS display this exact inline warning inside the Consumer Complaints section:
     > *"Reclamações indicam o histórico de atendimento de uma empresa, mas não provam que uma cláusula ou cobrança seja ilegal."*

4. **NOT A GPT WRAPPER ("AI SANDWICH" ARCHITECTURE):**
   - Never ask the LLM "Is this contract bad?" or "Give this a risk score."
   - **Pass 1 (AI):** Vision extraction ONLY -> strict JSON schema (`ExtractedDocument`).
   - **Middle (Deterministic Non-AI Code):** Live `BrasilAPI` CNPJ lookup + Live `Banco Central` interest rate lookup + Local `complaints.json` lookup + Local `legal_rules.json` lookup + Deterministic financial math & transparent point-based attention score (`0-100`).
   - **Pass 2 (AI):** Plain-Portuguese De-Jargonizer ONLY -> receives *strictly* the verified JSON from the Middle step and translates it into 6th-grade reading-level Portuguese + a mini-glossary, forbidden from inventing laws or facts.

5. **CAMERA / UPLOAD ONLY — NO VOICE INPUT, YES AUDIO OUTPUT:**
   - **DO NOT** build microphone input or speech-to-text (`SpeechRecognition`).
   - **DO** build camera capture (`capture="environment"`), gallery file upload, and built-in demo sample presets.
   - **DO** build **Audio Read-Aloud Output** (`AudioSummaryPlayer.tsx`) using browser-native `window.speechSynthesis` in `pt-BR` with Play, Pause, Stop, and speed toggle (`0.85x` Devagar / `1.0x` Normal).

6. **HONEST DOCUMENT PRIVACY & EPHEMERAL PROCESSING:**
   - **NEVER** write uploaded images, extracted text, or personal data to disk, logs, or any database. Process strictly in-memory inside the API route and discard immediately after returning the JSON response.
   - Do NOT promise "absolute privacy" or "total anonymity." Instead, provide an honest **"Privacidade e Seus Dados"** view explaining:
     - **Onde vai a imagem:** Enviada temporariamente em memória para o servidor da aplicação (Vercel) e processada pela API do Google Gemini para leitura do texto.
     - **Quem tem acesso:** A equipe Lê AÍ não armazena nem visualiza seus documentos. Como este é um protótipo experimental usando API gratuita de IA, recomendamos **cobrir CPF, RG, endereço completo e dados bancários** antes de fotografar.
     - **Quanto tempo fica guardado:** 0 segundos nos nossos servidores (nenhum banco de dados de documentos). No seu celular, o resultado fica apenas na memória da aba atual.
     - **Como apagar:** Toque no botão **"Apagar documento e resultado agora"** no topo do resultado ou feche a aba.
   - Show a visible pre-upload reminder banner right above the camera button: *"Dica de privacidade: cubra seu CPF, RG ou dados bancários antes de tirar a foto."*

7. **PROTECT INTERVIEWEE & ANONYMIZE ALL EXAMPLES:**
   - Any seeded case study or demo document inspired by fieldwork in Perus MUST be completely anonymized (e.g., *"Músico independente de Perus — caso ilustrativo"*, fictional agency names, no personal names or private contract details).

8. **DATA ACCESS HONESTY (NO UNAUTHORIZED SCRAPING):**
   - Only use verified open public APIs (`BrasilAPI`, `Banco Central BCB SGS`) and curated local open-data snapshots (`Consumidor.gov.br` / `Procon-SP` open CSV extracts, Planalto official law texts, ANEEL REN 1000). Do NOT attempt to scrape Reclame Aqui or private sites. Display snapshot dates clearly in the UI.

---

## 2. TECH STACK & SETUP

- **Framework:** Next.js 15 (App Router) with TypeScript (`strict: true`)
- **Styling:** Tailwind CSS v4 (or v3) — Mobile-first container (`max-w-md mx-auto min-h-dvh`)
- **Icons:** `lucide-react`
- **AI SDK:** `@google/genai` (official Google GenAI SDK)
- **Environment Variables (`.env.local`):**
  ```env
  GEMINI_API_KEY=your_google_ai_studio_free_key
  GEMINI_MODEL=gemini-2.5-flash
  NEXT_PUBLIC_USE_MOCK=false
  ```
- **Visual Design Direction (Phase 4 UI):**
  - The UI follows the reference design supplied by the project owner (soft graphite and grey surfaces, light grey and white cards, a charcoal list panel, round icon buttons, pill-shaped status chips, and a semicircle gauge for the attention score). The pitch-deck palette is **not** required.
  - Colors are chosen by the implementation for legibility and contrast (WCAG AA for body text), not fixed by this spec.
  - Attention levels must be distinguishable by more than color alone (label + score), and must never read as verdicts.
  - Keep the Lê AÍ identity: name, tagline "Entenda seus direitos. Proteja seu lar.", and the Team K-MAP credit.
  - Typography: Clean sans-serif (`Outfit` via `next/font/google`, as in the reference), minimum `15px–16px` body text for accessibility on phones, minimum `44px` tap targets.

---

## 3. EXACT FOLDER & FILE ARCHITECTURE

Create this exact structure:

```text
src/
├── app/
│   ├── layout.tsx                      # Root layout: lang="pt-BR", Outfit font (per the reference), dark theme, viewport config
│   ├── globals.css                     # Tailwind directives + custom scrollbar/focus styles
│   ├── page.tsx                        # Main shell: DisclaimerGate + 3-tab BottomNav (Analisar | Comunidade | Privacidade)
│   └── api/
│       └── analyze-document/
│           └── route.ts                # POST endpoint: Ephemeral "AI Sandwich" pipeline
├── types/
│   └── analysis.ts                     # All shared TypeScript interfaces & enums
├── data/
│   ├── legal_rules.json                # Curated legislation + official_guidance ruleset (strictly separated)
│   ├── complaints.json                 # Curated Consumidor.gov.br / Procon-SP open-data snapshot (with date metadata)
│   ├── case_studies.json               # Searchable anonymized Perus/SP case studies + seed community issues
│   ├── local_resources.json            # Official SP/Perus agencies + Amigos de Perus community channels
│   └── demo_samples.ts                 # 3 realistic anonymized sample documents for 1-tap demo/testing
├── lib/
│   ├── compressImage.ts                # Client-side HTML <canvas> JPEG compressor (max 1200px, quality 0.75, <350KB)
│   ├── externalApis.ts                 # Live BrasilAPI (CNPJ) + Banco Central (BCB SGS 25477) with 4s timeout & fallbacks
│   ├── riskEngine.ts                   # Deterministic financial math + transparent 0-100 scoring rubric
│   ├── sourceMatcher.ts                # Matches detected flags -> legislation, official_guidance, and complaints.json
│   ├── gemini.ts                       # Pass 1 (Vision JSON Extractor) + Pass 2 (Plain-Portuguese De-Jargonizer)
│   └── communityStore.ts               # Local-first community comments repository (localStorage + seed, swappable for DB)
└── components/
    ├── DisclaimerGate.tsx              # Mandatory first-use legal disclaimer modal
    ├── BottomNav.tsx                   # Fixed 3-tab mobile bottom navigation
    ├── CaptureView.tsx                 # Privacy nudge + Rear Camera + Gallery + 3 Demo Samples
    ├── LoadingView.tsx                 # Image preview + staged deterministic progress indicators
    ├── ResultView.tsx                  # Full analysis dashboard + instant "Apagar agora" button
    ├── AudioSummaryPlayer.tsx          # Browser pt-BR TTS player (Play/Pause/Stop + 0.85x/1.0x speed)
    ├── RiskBreakdownModal.tsx          # Expandable "Como avaliamos os riscos?" transparent rubric display
    ├── ClauseReviewCard.tsx            # Original quote -> "Em palavras simples" -> Mini-Glossário chips
    ├── SourcesSection.tsx              # Strictly separated: Legislação | Orientação Oficial | Reclamações + BrasilAPI Card
    ├── NextStepsCard.tsx               # Copyable pre-filled summary + Defensoria / Procon / Ouvidoria actions
    ├── CommunityView.tsx               # Searchable Case Studies + Common Issues Comments + Perus / Amigos de Perus links
    └── PrivacyAndSourcesView.tsx       # Data lifecycle disclosure, live/snapshot source registry, $0 cost/open-data info
```

---

## 4. STRICT TYPESCRIPT DATA CONTRACTS (`src/types/analysis.ts`)

Define and enforce these exact interfaces across frontend and backend:

```typescript
export type DocumentType =
  | "music_or_service_contract"
  | "credit_card_or_loan"
  | "electricity_or_water_bill"
  | "utility_shutoff_notice"
  | "rental_contract"
  | "other";

export type FlagCode =
  | "minimum_revenue_penalty_trap"
  | "unpaid_extra_chores_clause"
  | "long_exclusivity_lockin"
  | "high_credit_interest"
  | "hidden_annual_or_admin_fee"
  | "solar_grid_connection_dispute"
  | "power_diversion_accusation"
  | "utility_shutoff_warning"
  | "illegal_double_rental_guarantee"
  | "unclear_or_one_sided_terms";

export type SourceCategory = "legislation" | "official_guidance" | "consumer_complaints";

export interface ExtractedClause {
  clauseLabel: string;          // e.g., "Cláusula 7ª" or "Quadro de Juros"
  originalQuote: string;        // Exact verbatim snippet from document
  flagCode: FlagCode;
  financialValueBrl?: number | null;
}

export interface ExtractedDocument {
  docType: DocumentType;
  documentTitle: string;        // Short descriptive title in pt-BR
  cnpj: string | null;          // 14 digits only, stripped of punctuation, or null
  companyName: string | null;
  monthlyInterestRatePct: number | null;
  annualFeeBrl: number | null;
  penaltyAmountBrl: number | null;
  contractDurationMonths: number | null;
  detectedFlags: FlagCode[];
  extractedClauses: ExtractedClause[];
  ocrConfidenceNote?: string;
}

export interface BrasilApiCompany {
  cnpj: string;
  razaoSocial: string;
  nomeFantasia: string | null;
  situacaoCadastral: string;    // e.g., "ATIVA", "BAIXADA", "INAPTA"
  dataInicioAtividade: string;  // YYYY-MM-DD
  companyAgeMonths: number | null;
  cnaePrincipal: string;
  capitalSocialBrl: number;
  uf: string;
  municipio: string;
  dataSource: "live_brasilapi" | "cached_fallback" | "unavailable";
  fetchedAt: string;
}

export interface BcbBenchmark {
  seriesCode: string;           // "25477" (Cartão de crédito rotativo PF - taxa mensal)
  monthlyAvgRatePct: number;
  referenceDate: string;
  dataSource: "live_bcb_sgs" | "cached_fallback";
}

export interface ComplaintStats {
  companyMatched: string;
  sourceName: string;           // "Consumidor.gov.br (Dados Abertos)"
  snapshotPeriod: string;       // e.g., "2024–2025 (Snapshot local)"
  totalComplaints: number;
  resolutionRatePct: number;
  avgResponseDays: number;
  satisfactionScoreOutOf5: number;
  legalDisclaimer: string;      // Mandatory note: complaints do not prove illegality
}

export interface VerifiedSourceItem {
  id: string;
  category: SourceCategory;     // Strictly "legislation" | "official_guidance"
  citation: string;             // e.g., "CDC (Lei 8.078/1990), Art. 51, IV"
  title: string;
  summaryPtBr: string;
  officialUrl: string;
  lastVerified: string;
}

export interface FinancialImpactMath {
  annualEffectiveRatePct?: number;          // Compound CET from monthly rate
  vsBcbDifferencePctPoints?: number;        // Document monthly rate - BCB average
  sixMonthDebtOn500Brl?: number;            // Concrete example: R$ 500 unpaid for 6 months
  worstCasePenaltyBrl?: number;             // e.g., R$ 20.000
  monthlyBreakEvenTargetBrl?: number;       // e.g., penalty / contractDurationMonths
  plainMathHighlights: string[];            // Deterministic pt-BR bullet strings
}

export interface RiskFactorBreakdown {
  ruleId: string;
  labelPtBr: string;
  pointsAdded: number;
  reasonPtBr: string;
}

export interface DeterministicRiskResult {
  score: number;                            // 0 to 100
  level: "low" | "moderate" | "high";
  labelPtBr: string;                        // NEVER "Ilegal" — e.g., "Atenção alta — Vale revisar antes de assinar"
  breakdown: RiskFactorBreakdown[];
}

export interface GlossaryItem {
  term: string;
  simpleExplanation: string;
}

export interface PlainClauseExplanation {
  clauseLabel: string;
  originalQuote: string;
  statusBadge: "Vale revisar com atenção" | "Ponto de atenção";
  plainPortuguese: string;                  // Jargon-free, 6th-grade reading level, concrete real-world impact
  whyItMattersForHomeOrBudget: string;
  relatedSourceCitations: string[];
  glossary: GlossaryItem[];
}

export interface ActionStep {
  title: string;
  description: string;
  institutionName?: string;
  phone?: string;
  url?: string;
}

export interface AnalysisResponse {
  analysisId: string;
  processedAt: string;
  ephemeralNotice: string;
  extracted: ExtractedDocument;
  companyCheck: BrasilApiCompany | null;
  bcbBenchmark: BcbBenchmark | null;
  financialMath: FinancialImpactMath;
  risk: DeterministicRiskResult;
  sources: {
    legislation: VerifiedSourceItem[];
    officialGuidance: VerifiedSourceItem[];
    consumerComplaints: ComplaintStats | null;
  };
  plainSummary: {
    headline: string;
    overviewPtBr: string;
    spokenScriptPtBr: string;               // Natural, clear script optimized for Web Speech API pt-BR playback
    clauses: PlainClauseExplanation[];
    globalGlossary: GlossaryItem[];
    nextSteps: ActionStep[];
    copyableCaseSummaryPtBr: string;        // Pre-filled summary user can copy for Procon / Defensoria Pública
    professionalReferralNotice: string;
  };
}
```

---

## 5. DETERMINISTIC NON-AI CORE SPECIFICATIONS

### A. Live External APIs (`src/lib/externalApis.ts`)
1. **`fetchCompanyByCnpj(rawCnpj: string): Promise<BrasilApiCompany | null>`**
   - Sanitize input to 14 digits (`rawCnpj.replace(/\D/g, "")`). Return `null` if length !== 14.
   - Fetch `https://brasilapi.com.br/api/cnpj/v1/${cleanCnpj}` with an `AbortController` timeout of **4000ms**.
   - Compute `companyAgeMonths` deterministically from `data_inicio_atividade`.
   - If the request fails or times out, return a clean `unavailable` or cached demo fallback (never throw an unhandled error that breaks the scan).

2. **`fetchBcbCreditCardBenchmark(): Promise<BcbBenchmark>`**
   - Fetch `https://api.bcb.gov.br/dados/serie/bcdata.sgs.25477/dados/ultimos/1?formato=json` with a **4000ms** timeout.
   - Parse `valor` (monthly revolving credit card interest rate average in Brazil) and `data`.
   - Fallback if BCB API times out: `{ seriesCode: "25477", monthlyAvgRatePct: 14.5, referenceDate: "Referência em cache", dataSource: "cached_fallback" }`.

### B. Deterministic Financial Math & Transparent Risk Engine (`src/lib/riskEngine.ts`)
Implement pure, unit-testable functions with ZERO LLM calls:

1. **Financial Math (`computeFinancialImpact`):**
   - If `monthlyInterestRatePct` is present (`r = rate / 100`):
     - Annual compound rate: `((Math.pow(1 + r, 12) - 1) * 100)` rounded to 1 decimal.
     - Concrete 6-month R$ 500 debt example: `500 * Math.pow(1 + r, 6)`.
     - Compare against `bcbBenchmark.monthlyAvgRatePct` -> compute difference in percentage points.
   - If `penaltyAmountBrl` is present:
     - Set `worstCasePenaltyBrl = penaltyAmountBrl`.
     - If `contractDurationMonths` > 0, compute `monthlyBreakEvenTargetBrl = penaltyAmountBrl / contractDurationMonths`.
   - Generate clear, deterministic `plainMathHighlights` strings in `pt-BR`.

2. **Transparent Risk Scoring Rubric (`computeDeterministicRisk`):**
   Start at `0`, cap at `100`, and append a `RiskFactorBreakdown` item for every triggered rule so the UI can show the user *exact* math:
   - `minimum_revenue_penalty_trap` present: **+35 pts** (*"Cláusula de meta financeira com cobrança de diferença do bolso"*)
   - `unpaid_extra_chores_clause` present: **+20 pts** (*"Exigência de tarefas fora do escopo combinado sem remuneração clara"*)
   - `long_exclusivity_lockin` OR `contractDurationMonths >= 18`: **+15 pts** (*"Prazo longo de fidelidade ou exclusividade"*)
   - `penaltyAmountBrl >= 5000`: **+15 pts** (*"Multa ou exposição financeira elevada"*)
   - `monthlyInterestRatePct` exceeds BCB benchmark: **+25 pts** (*"Juros mensais acima da média do Banco Central"*)
   - `hidden_annual_or_admin_fee` present: **+15 pts** (*"Tarifas ou anuidade nas letras miúdas"*)
   - `utility_shutoff_warning` OR `power_diversion_accusation` OR `solar_grid_connection_dispute`: **+25 pts** (*"Risco direto à estabilidade de energia/água na residência"*)
   - `illegal_double_rental_guarantee`: **+30 pts** (*"Possível exigência duplicada de garantia de aluguel"*)
   - `companyCheck` status is NOT `"ATIVA"`: **+30 pts** (*"Situação cadastral da empresa na Receita Federal não está ATIVA"*)
   - `companyCheck.companyAgeMonths !== null && companyCheck.companyAgeMonths < 6`: **+15 pts** (*"Empresa aberta há menos de 6 meses"*)
   - `consumerComplaints` exists AND `resolutionRatePct < 70`: **+15 pts** (*"Índice de solução abaixo de 70% no Consumidor.gov.br — indicador de atendimento"*)
   - **Map score to non-verdict labels:**
     - `0–34`: `level: "low"`, `labelPtBr: "Atenção baixa — Leia com calma antes de decidir"`
     - `35–64`: `level: "moderate"`, `labelPtBr: "Atenção moderada — Alguns pontos valem revisão"`
     - `65–100`: `level: "high"`, `labelPtBr: "Atenção alta — Vale revisar com um profissional antes de assinar"`

### C. Curated Verified Data Files (`src/data/`)
1. **`src/data/legal_rules.json`:** Populate with accurate, real Brazilian entries strictly separated by `category`:
   - **`legislation`**:
     - `cdc_art_51`: CDC (Lei 8.078/1990), Art. 51 — Cláusulas que colocam o consumidor em desvantagem exagerada podem ser questionadas.
     - `cdc_art_46_47`: CDC, Arts. 46 e 47 — Contratos devem ser escritos de forma clara; cláusulas confusas costumam ser interpretadas de forma mais favorável ao consumidor.
     - `cdc_art_49`: CDC, Art. 49 — Direito de arrependimento em até 7 dias para contratações feitas fora do estabelecimento comercial (internet/telefone).
     - `cdc_art_52`: CDC, Art. 52 — Direito de saber previamente a taxa de juros mensal/anual e o custo total em compras a crédito.
     - `cc_art_423`: Código Civil (Lei 10.406/2002), Art. 423 — Em contratos de adesão com cláusulas ambíguas, adota-se a interpretação mais favorável a quem assinou o modelo pronto.
     - `lei_inquilinato_art_37`: Lei do Inquilinato (Lei 8.245/1991), Art. 37, parágrafo único — Proíbe exigir mais de uma modalidade de garantia no mesmo contrato de aluguel (ex: caução + fiador).
   - **`official_guidance`**:
     - `aneel_ren_1000_corte`: ANEEL Resolução Normativa nº 1.000/2021 — Estabelece aviso prévio obrigatório de 15 dias antes da suspensão por inadimplência e veda corte em sextas, fins de semana e feriados.
     - `aneel_ren_1000_solar`: ANEEL REN nº 1.000/2021 (Microgeração Distribuída) — Energia solar residencial é permitida no Brasil, mas a conexão à rede elétrica exige solicitação e aprovação formal junto à distribuidora; divergências de medição têm rito próprio de defesa.
     - `aneel_ren_1000_toí`: ANEEL REN nº 1.000/2021 (Irregularidade / TOI) — Em acusações de irregularidade na medição de energia, o consumidor tem direito a acompanhar a perícia, receber cópia do Termo de Ocorrência e Inspeção (TOI) e apresentar defesa administrativa.
     - `defensoria_sp_guide`: Defensoria Pública do Estado de São Paulo — Atendimento jurídico gratuito para pessoas dentro dos critérios de renda em disputas de contratos, moradia e consumo.
     - `procon_sp_guide`: Fundação Procon-SP — Orientação e mediação gratuita em relações de consumo, cartões de loja e serviços essenciais (Telefone 151 / Portal Procon-SP).

2. **`src/data/complaints.json`:** Include realistic, clearly-dated open-data snapshot entries modeled on `Consumidor.gov.br` (Boletim 2024 / Dados Abertos) for major categories encountered in São Paulo (e.g., Enel Distribuição São Paulo, Sabesp, major retail store-card issuers / financeiras, telecoms) with `snapshotPeriod: "Dados Abertos Consumidor.gov.br (2024)"` and fuzzy lowercase matching by company name or partial token.

3. **`src/data/local_resources.json`:** Separate into two distinct groups:
   - **Canais Oficiais (Gratuitos):** Defensoria Pública SP (`https://www.defensoria.sp.def.br`, 0800 773 4340), Procon-SP (`https://www.procon.sp.gov.br`, 151), Consumidor.gov.br (`https://www.consumidor.gov.br`), Ouvidoria ANEEL (167), CRAS Perus / Subprefeitura Perus-Anhanguera.
   - **Canais Comunitários Locais (Informação de Bairro — Não Oficiais):** **Amigos de Perus** (Facebook & Instagram — páginas comunitárias locais para avisos do bairro, quedas de energia e mobilização em Perus), claramente rotulado como *rede comunitária independente, não órgão jurídico*.

4. **`src/data/case_studies.json`:** Include 5 anonymized, searchable case studies grounded in Perus daily life:
   - Contrato artístico/agenciamento com meta financeira elevada (anonymized — *"Músico independente da Zona Noroeste"*).
   - Cartão de loja com juros rotativos e anuidade nas letras miúdas.
   - Aviso de corte de energia elétrica / acusação de irregularidade após instalar energia solar.
   - Contrato de aluguel pedindo caução e fiador ao mesmo tempo.
   - Cobrança duplicada / problema em serviço essencial durante apagão no bairro.

5. **`src/data/demo_samples.ts`:** Create 3 built-in anonymized sample payloads (with realistic SVG/rendered paper document preview images or structured text triggers) so users or judges can test the full pipeline with **1 tap** if they don't have a physical paper contract in hand:
   - **Exemplo 1:** Contrato de Agenciamento Musical (Cláusula 7ª de R$ 20.000 + tarefas extras + prazo 24 meses, usando um CNPJ público de teste).
   - **Exemplo 2:** Proposta de Cartão de Loja (Juros 18,9% a.m. + anuidade oculta).
   - **Exemplo 3:** Notificação de Energia Elétrica / Energia Solar (Aviso de divergência de consumo e corte).

---

## 6. THE "AI SANDWICH" BACKEND (`src/app/api/analyze-document/route.ts` & `src/lib/gemini.ts`)

1. **Request Handling:**
   - Accept `multipart/form-data` containing `image` (compressed JPEG/PNG, max 4 MB) OR JSON `{ demoSampleId: string }`.
   - Convert `image` to base64 **in memory only** (never write to `fs`).
   - If `NEXT_PUBLIC_USE_MOCK === "true"` or `GEMINI_API_KEY` is missing, gracefully run the deterministic engine against a clear demo fallback and indicate demo mode rather than crashing.

2. **Pass 1 — Gemini Vision Extraction (`extractDocumentWithGemini`):**
   - Use `@google/genai` with `responseMimeType: "application/json"` and a strict `responseSchema` matching `ExtractedDocument`.
   - System instruction: Extract ONLY factual fields visible in the document (`cnpj`, `companyName`, `monthlyInterestRatePct`, `penaltyAmountBrl`, `contractDurationMonths`, verbatim `originalQuote` strings, and matching `FlagCode` items). If a field is not visible, return `null`. Never invent numbers or CNPJs.

3. **Middle — Deterministic Verification:**
   - Run `fetchCompanyByCnpj` (if CNPJ extracted) and `fetchBcbCreditCardBenchmark` (in parallel via `Promise.all`).
   - Run `matchSourcesAndComplaints` against `legal_rules.json` and `complaints.json`.
   - Run `computeFinancialImpact` and `computeDeterministicRisk`.

4. **Pass 2 — Plain-Portuguese De-Jargonizer (`generatePlainOrientationWithGemini`):**
   - Input: ONLY the verified deterministic JSON object (`extracted`, `companyCheck`, `bcbBenchmark`, `financialMath`, `risk`, `sources`).
   - Strict System Instruction:
     - You are **Lê AÍ**, a Brazilian legal orientation explainer (NOT a lawyer).
     - Translate legal and financial jargon into warm, clear, everyday Brazilian Portuguese (6th-grade reading level, short sentences, concrete examples in Reais).
     - **FORBIDDEN:** Never declare a contract illegal, void, or guaranteed to win in court. Always use *"vale revisar com atenção"*, *"ponto que merece cuidado"*, *"confirme com um profissional"*.
     - **FORBIDDEN:** Never cite any law or case that was not provided in `sources`.
     - For every flagged clause, output: (1) `plainPortuguese` starting with concrete impact (e.g., *"Em palavras simples: ..."*), (2) `whyItMattersForHomeOrBudget`, (3) a `glossary` defining any difficult words present in that clause (e.g., *Cláusula penal, Juros rotativos, CET, TOI, Caução*).
     - Generate `spokenScriptPtBr`: a concise, friendly 30–45 second script written for voice playback (no markdown symbols, no abbreviations like "R$" without natural phrasing — write "vinte mil reais" or "reais" naturally).
     - Generate `copyableCaseSummaryPtBr`: a clean, structured plain-text summary the resident can paste into Procon-SP, Consumidor.gov.br, or show at the Defensoria Pública.

---

## 7. MOBILE-FIRST UI & INTERACTION SPECS

Design strictly for a phone screen (`max-w-md mx-auto`), following the reference design direction in §2 (Visual Design Direction):

1. **`DisclaimerGate.tsx` (Mandatory First Entry):**
   - Full-screen modal blocking the app until accepted.
   - Displays Lê AÍ logo, tagline, 3 clear bullet points (O que o Lê AÍ faz / O que ele NÃO faz / Como protegemos sua foto), checkbox *"Entendi que o Lê AÍ é uma ferramenta informativa e não substitui um advogado"*, and primary button **"Continuar para o Lê AÍ"**.

2. **Tab 1 — `Analisar` (3-State Flow: `capture` -> `analyzing` -> `result`):**
   - **`CaptureView.tsx`:**
     - Brand header: **Lê AÍ** + subtitle *"Entenda seus direitos. Proteja seu lar."*
     - Prominent Privacy Nudge Card: *"Antes de fotografar, cubra seu CPF, RG ou dados bancários."*
     - Primary CTA Button (large, most prominent action): **"Tirar Foto do Documento"** wired to `<input type="file" accept="image/*" capture="environment" />`.
     - Secondary Button: **"Escolher da Galeria"** wired to `<input type="file" accept="image/*" />`.
     - Quick Demo Section (*"Ou teste agora com um exemplo anônimo"*): 3 tappable chips (**Contrato Musical**, **Cartão de Loja**, **Aviso de Energia/Solar**).
     - Client-side compression via `src/lib/compressImage.ts` runs automatically before `fetch('/api/analyze-document')`.
   - **`LoadingView.tsx`:**
     - Shows blurred/preview thumbnail of the captured document + animated 4-step checklist:
       1. Comprimindo imagem no seu celular...
       2. Extraindo cláusulas e valores...
       3. Consultando Receita Federal, Banco Central e fontes oficiais...
       4. Traduzindo juridiquês para português simples...
   - **`ResultView.tsx`:**
     - **Top Bar:** Back button + prominent red-outlined **"Apagar agora"** button (immediately wipes result state, revokes blob URLs, clears session memory, and shows toast *"Documento e análise apagados da memória."*).
     - **Attention Score Card:** Score gauge (`0–100`), color-coded non-verdict label, headline, overview, and **"Como calculamos isso?"** button opening `RiskBreakdownModal.tsx` (showing every rule & point added).
     - **`AudioSummaryPlayer.tsx`:** Prominent card right below the score: **"Ouvir resumo em português"** with Play / Pause / Stop buttons and a **0.85x (Mais devagar) / 1.0x (Normal)** speed toggle using `window.speechSynthesis` (select a `pt-BR` voice if available; show graceful message if browser lacks TTS).
     - **Financial Math Card (when numbers exist):** Concrete Reais breakdown + visual comparison bar against the live **Banco Central** interest rate.
     - **Flagged Clauses (`ClauseReviewCard.tsx`):** Each card displays:
       - Badge: **"Vale revisar com atenção"** + Clause Label
       - Collapsible/subtle box: *Texto original encontrado*
       - Highlighted box: **"Em palavras simples"** (plain Portuguese)
       - Expandable/pill **Mini-Glossário** explaining legal/financial terms in that clause
     - **Separated Sources (`SourcesSection.tsx`):** Strictly 3 distinct subsections with icons and clear badges:
       1. **Legislação** (clickable links to official Planalto texts)
       2. **Orientação Oficial** (ANEEL / Procon-SP / Defensoria Pública)
       3. **Empresa & Reclamações de Consumidores** (Live `BrasilAPI` card showing Razão Social, Situação Cadastral, Idade da empresa, CNAE + `Consumidor.gov.br` resolution rate & response time + **mandatory disclaimer box**: *"Reclamações indicam histórico de atendimento, mas não provam que uma cláusula seja ilegal."*)
     - **`NextStepsCard.tsx`:** Practical step-by-step guidance + **"Copiar resumo para levar ao Procon / Defensoria"** button (`navigator.clipboard.writeText`) + direct tap-to-call `tel:151` (Procon-SP) and external links to Defensoria Pública SP.
     - **Persistent Footer:** *"Lê AÍ não é advogado e não presta aconselhamento jurídico oficial. Em casos complexos ou urgentes, procure a Defensoria Pública ou um advogado (OAB)."*

3. **Tab 2 — `Comunidade` (`CommunityView.tsx`):**
   - **Searchable Anonymized Case Studies:** Search bar + category filter pills (*Todos, Moradia & Energia, Contratos, Cartões & Crédito*). Cards expand to show the plain-language lesson, separated sources, and next steps.
   - **Common Issues & Comments Board (*Dúvidas e Relatos Comuns*):**
     - Lists anonymized common neighborhood issues with user comments (seeded with 4 helpful Perus-context discussions).
     - Form to post a new comment/tip (stored via `communityStore.ts` in `localStorage` for the $0 prototype, with a clear label *"Modo demonstração local"* and an input warning: *"Não publique seu CPF, telefone ou nome completo de terceiros."*).
   - **Local Perus Connections Card (*Conexão Local — Perus*):**
     - Lists official free services in SP/Perus (Defensoria Pública SP, Procon-SP 151, CRAS Perus).
     - Lists **Amigos de Perus** (Facebook & Instagram community pages) clearly labeled as *"Páginas comunitárias do bairro para informações locais — não são órgãos jurídicos"*.

4. **Tab 3 — `Privacidade & Fontes` (`PrivacyAndSourcesView.tsx`):**
   - **Data Lifecycle Table:** Clear Q&A cards answering: *Onde meus documentos são guardados? Quem tem acesso? Por quanto tempo ficam salvos? Como posso apagar?* (Explicitly honest about Gemini API processing and 0-second storage on Lê AÍ servers).
   - **One-Tap "Apagar todos os dados locais" Button:** Clears local comments, disclaimer preference (optional toggle), and any cached session state.
   - **Verified Data Sources & Freshness Registry:** Lists every source used (`BrasilAPI` — Ao vivo, `Banco Central BCB SGS` — Ao vivo, `Consumidor.gov.br` — Dados Abertos Snapshot 2024, `Planalto CDC / Código Civil / Lei do Inquilinato` — Legislação oficial, `ANEEL REN 1.000/2021` — Regulação oficial) with clear note that the app does NOT perform unauthorized scraping.
   - **Transparency & $0 Experimental Notice:** Briefly explains the open-source/free experimental stack and sustainability note (public interest / municipal / community partnership model).

---

## 8. BUILD ORDER & VERIFICATION CHECKLIST

Execute in this exact order and run `npm run build` / `npx tsc --noEmit` after completing Phase 3 and Phase 5:

1. **Phase 1:** Initialize project dependencies (`lucide-react`, `@google/genai`), configure the Tailwind theme in `layout.tsx` & `globals.css` per §2 Visual Design Direction, and write `src/types/analysis.ts`.
2. **Phase 2:** Create all curated data files (`legal_rules.json`, `complaints.json`, `case_studies.json`, `local_resources.json`, `demo_samples.ts`) and build the pure deterministic modules (`externalApis.ts`, `sourceMatcher.ts`, `riskEngine.ts`).
3. **Phase 3:** Implement `src/lib/gemini.ts` and `src/app/api/analyze-document/route.ts` with strict JSON schemas, ephemeral memory-only image handling, and safe fallback when `GEMINI_API_KEY` is absent.
4. **Phase 4:** Build `compressImage.ts`, `communityStore.ts`, and all UI components (`DisclaimerGate`, `BottomNav`, `CaptureView`, `LoadingView`, `ResultView`, `AudioSummaryPlayer`, `RiskBreakdownModal`, `ClauseReviewCard`, `SourcesSection`, `NextStepsCard`, `CommunityView`, `PrivacyAndSourcesView`).
5. **Phase 5 (Verification):**
   - Confirm TypeScript compiles with zero errors (`npx tsc --noEmit`).
   - Confirm `DisclaimerGate` blocks app entry until checked and confirmed.
   - Confirm clicking any of the 3 Demo Samples runs end-to-end, returns separated `legislation` / `official_guidance` / `consumer_complaints` sections, calculates deterministic math, reads aloud in `pt-BR`, and clears cleanly when **"Apagar agora"** is tapped.
   - Confirm zero microphone/voice-input code exists anywhere in the repo.
   - Confirm no uploaded image is ever written to disk or logged to `console.log`.