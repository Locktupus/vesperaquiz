// Índice de valores clínicos: o que pode aparecer num caso clínico, como pode
// estar escrito e como se mostra (ícone, sigla, valor e unidade).
//
// É a fonte única: o cartão do caso clínico lê o texto com estas regras, e a
// página #/valores mostra este índice a quem escreve questões. Os valores
// mostram-se tal como estão no texto, sem os classificar como altos ou baixos.
// As referências (`ref`) são só para o índice e vêm das fontes em SOURCES.

export const SOURCES = {
  news2: { short: 'NEWS2', title: 'Royal College of Physicians, National Early Warning Score (NEWS) 2, 2017', url: 'https://www.rcp.ac.uk/improving-care/resources/national-early-warning-score-news-2/' },
  esc: { short: 'ESC 2024', title: 'ESC 2024, Guidelines for the management of elevated blood pressure and hypertension', url: 'https://www.escardio.org/Guidelines/Clinical-Practice-Guidelines/Elevated-Blood-Pressure-and-Hypertension' },
  gcs: { short: 'Teasdale e Jennett, 1974', title: 'Teasdale G, Jennett B. Assessment of coma and impaired consciousness. Lancet 1974', url: 'https://www.ncbi.nlm.nih.gov/books/NBK513298/' },
  dgs: { short: 'DGS 2003', title: 'Direção-Geral da Saúde, Circular Normativa n.º 9/DGCG: a dor como 5.º sinal vital', url: 'https://aped-dor.org/images/documentos/dor_5_sinal_vital/Circular_Dor_5_Sinal_Vital.PDF' },
  who: { short: 'OMS', title: 'Organização Mundial da Saúde, classificação do IMC no adulto', url: 'https://www.who.int/data/gho/data/themes/topics/topic-details/GHO/body-mass-index' },
};

export const GROUPS = [
  { id: 'vitais', label: 'Sinais vitais' },
  { id: 'cabeceira', label: 'Avaliação à cabeceira' },
  { id: 'corpo', label: 'Antropometria' },
  { id: 'analises', label: 'Análises' },
];

const N = '(\\d+(?:[.,]\\d+)?)';
const CMP = '([<>≤≥]\\s*)?';
/* Separador entre o nome e o valor: «PA 120/80», «PA: 120/80», «PA de 120/80», «PA = 120/80». */
const SEP = '\\s*(?::|=|é de|de|a|em|com)?\\s*';
/* Nas análises, o valor pode vir umas palavras depois do nome (na mesma frase). */
const GAP = '[^.;:\\d]{0,45}?';

const rx = (s) => new RegExp(s, 'iu');

/**
 * Cada parâmetro: id, sigla (key), nome (label), grupo, ícone, regras (res),
 * leitura (read: devolve [valor, unidade, nota]), formas de escrita (writes)
 * e referência no adulto (ref: short para a tabela, text para o índice, src
 * para a fonte) quando há uma norma clara.
 */
export const METRICS = [
  /* ---------- sinais vitais ---------- */
  {
    id: 'pa', key: 'PA', label: 'Pressão arterial', group: 'vitais', ic: 'gauge', unit: 'mmHg',
    res: [
      rx(`\\b(?:PA|TA|pressão arterial|tensão arterial)(?!M)${SEP}(\\d{2,3})\\s*(?:\\/|x|×)\\s*(\\d{2,3})\\s*(?:mm\\s?Hg)?((?:\\s+(?:em|no|na)\\s+(?:ortostatismo|decúbito|pé|repouso)))?`),
      rx(`\\b(?:PA|TA|pressão arterial|tensão arterial)(?: sistólica)?${SEP}(\\d{2,3})\\s*mm\\s?Hg(\\s*\\(?\\s*sistólica\\s*\\)?)`),
    ],
    read: (m, i) => (i === 0 ? [`${m[1]}/${m[2]}`, 'mmHg', m[3]?.trim().replace(/^(em|no|na)\s+/i, '')] : [m[1], 'mmHg', 'sistólica']),
    writes: ['PA 120/80 mmHg', 'TA: 98 x 62 mmHg', 'pressão arterial de 142/90 mmHg', 'tensão arterial 88/56 mmHg em ortostatismo', 'pressão arterial de 160 mmHg (sistólica)'],
    ref: { short: '< 120/70 mmHg', text: 'Não elevada < 120/70; elevada 120–139/70–89; hipertensão ≥ 140/90 mmHg (consultório).', src: 'esc' },
  },
  {
    id: 'pam', key: 'PAM', label: 'Pressão arterial média', group: 'vitais', ic: 'gauge', unit: 'mmHg',
    res: [rx(`\\b(?:PAM|pressão arterial média)${SEP}(\\d{2,3})\\s*(?:mm\\s?Hg)?`)],
    read: (m) => [m[1], 'mmHg'],
    writes: ['PAM 65 mmHg', 'pressão arterial média de 70 mmHg'],
  },
  {
    id: 'fc', key: 'FC', label: 'Frequência cardíaca', group: 'vitais', ic: 'heartbeat', unit: '/min',
    res: [
      rx(`\\b(?:FC|frequência cardíaca|freq\\.? cardíaca)${SEP}(\\d{2,3})\\s*(?:\\/\\s*min|bpm|b\\.?p\\.?m\\.?|batimentos(?:\\s*por minuto|\\/min)?)?`),
      rx(`\\b(?:pulso|frequência de pulso)${SEP}(\\d{2,3})\\s*(?:\\/\\s*min|bpm|batimentos)`),
    ],
    read: (m, i) => [m[1], '/min', i === 1 ? 'pulso' : null],
    writes: ['FC 88/min', 'FC: 114 bpm', 'frequência cardíaca de 110 bpm', 'pulso 92/min'],
    ref: { short: '51–90/min', text: 'NEWS2 pontua 0 entre 51 e 90/min.', src: 'news2' },
  },
  {
    id: 'fr', key: 'FR', label: 'Frequência respiratória', group: 'vitais', ic: 'wind', unit: '/min',
    res: [rx(`\\b(?:FR|frequência respiratória|freq\\.? respiratória)${SEP}(\\d{1,2})\\s*(?:\\/\\s*min|cpm|ciclos(?:\\s*por minuto|\\/min)?|irpm|ipm|rpm)?`)],
    read: (m) => [m[1], '/min'],
    writes: ['FR 20/min', 'FR 24 cpm', 'frequência respiratória de 22 ciclos/min', 'FR: 26 irpm'],
    ref: { short: '12–20/min', text: 'NEWS2 pontua 0 entre 12 e 20/min.', src: 'news2' },
  },
  {
    id: 't', key: 'T', label: 'Temperatura', group: 'vitais', ic: 'thermometer', unit: '°C',
    res: [
      rx(`\\b(T\\s?ax|T\\s?t|T\\s?r|T|temperatura(?:\\s+(?:axilar|timpânica|auricular|retal|oral|central))?)${SEP}(\\d{2}(?:[.,]\\d{1,2})?)\\s*[ºo°]\\s*C`),
      rx(`(?:febril|apirético|apirética|subfebril)\\s*\\(?\\s*(\\d{2}(?:[.,]\\d)?)\\s*[ºo°]\\s*C`),
    ],
    read: (m, i) => {
      if (i === 1) return [m[1], '°C'];
      const site = /ax|axilar/i.test(m[1]) ? 'axilar' : /^t\s?t|timp|auric/i.test(m[1]) ? 'timpânica' : /^t\s?r|retal/i.test(m[1]) ? 'retal' : /oral/i.test(m[1]) ? 'oral' : /central/i.test(m[1]) ? 'central' : null;
      return [m[2], '°C', site];
    },
    writes: ['T 36,8 ºC', 'Tax 38,5 °C', 'temperatura axilar de 37,9 °C', 'febril (39,6 °C)'],
    ref: { short: '36,1–38,0 °C', text: 'NEWS2 pontua 0 entre 36,1 e 38,0 °C.', src: 'news2' },
  },
  {
    id: 'spo2', key: 'SpO₂', label: 'Saturação periférica de O₂', group: 'vitais', ic: 'drop', unit: '%',
    res: [rx(`\\b(?:Sp\\s?O[₂2]|Sat\\.?\\s?O[₂2]|saturação(?:\\s+periférica)?(?:\\s+de\\s+(?:O[₂2]|oxigénio|oxigênio))?|saturando)${SEP}(\\d{2,3})\\s*%((?:\\s*\\(?\\s*(?:aa|em ar ambiente|ar ambiente)\\s*\\)?)|(?:\\s*(?:com|sob)\\s+O[₂2]\\s*(?:a\\s*)?\\d+(?:[.,]\\d)?\\s*L\\/min)|(?:\\s*(?:com|sob)\\s+FiO[₂2]\\s*(?:de\\s*)?\\d+\\s*%))?`)],
    read: (m) => {
      const note = m[2] ? (/aa|ambiente/i.test(m[2]) ? 'ar ambiente' : m[2].trim().replace(/^(com|sob)\s+/i, '')) : null;
      return [m[1], '%', note];
    },
    writes: ['SpO₂ 97%', 'SpO2 94% (aa)', 'Sat O2 89% em ar ambiente', 'saturação periférica de O₂ de 92% com O₂ a 2 L/min'],
    ref: { short: '≥ 96%', text: 'NEWS2 (escala 1) pontua 0 a partir de 96%.', src: 'news2' },
  },

  /* ---------- avaliação à cabeceira ---------- */
  {
    id: 'dor', key: 'Dor', label: 'Intensidade da dor', group: 'cabeceira', ic: 'lightning', unit: '/10',
    res: [rx(`\\b(?:dor|EVA|EN|escala (?:numérica|visual analógica)(?: da dor)?)\\b[^.;\\d]{0,30}?(\\d{1,2})\\s*\\/\\s*10\\b`)],
    read: (m) => [m[1], '/10'],
    writes: ['dor 7/10', 'EVA 8/10', 'dor de intensidade 6/10 na escala numérica'],
    ref: { short: '0/10 (sem dor)', text: 'Registo de 0 (sem dor) a 10 (dor máxima), sempre na mesma escala.', src: 'dgs' },
  },
  {
    id: 'gcs', key: 'Glasgow', label: 'Escala de Coma de Glasgow', group: 'cabeceira', ic: 'brain', unit: '/15',
    res: [
      rx(`\\b(?:ECG|GCS|escala de (?:coma de )?Glasgow|Glasgow)(?:\\s+(?:de|em|=|:))?\\s*(\\d{1,2})(?!\\s*deriva)(?:\\s*\\/\\s*15)?(?:\\s*\\(?\\s*([OE]\\s?\\d\\s?V\\s?\\d\\s?M\\s?\\d)\\s*\\)?)?`),
      rx(`\\b([OE])(\\d)\\s?V(\\d)\\s?M(\\d)\\b`),
    ],
    read: (m, i) => {
      if (i === 1) return [String(+m[2] + +m[3] + +m[4]), '/15', `${m[1].toUpperCase()}${m[2]} V${m[3]} M${m[4]}`];
      const n = +m[1];
      if (n < 3 || n > 15) return null;
      return [m[1], '/15', m[2]?.replace(/\s/g, '').replace(/([OE]\d)(V\d)(M\d)/i, '$1 $2 $3') || null];
    },
    writes: ['ECG 14', 'GCS 13 (O3V4M6)', 'escala de coma de Glasgow de 9', 'Glasgow 15/15'],
    ref: { short: '15/15', text: 'De 3 (sem resposta) a 15; registar também os componentes O (ou E), V e M.', src: 'gcs' },
  },
  {
    id: 'glic-cap', key: 'Glic. cap.', label: 'Glicemia capilar', group: 'cabeceira', ic: 'drop-half', unit: 'mg/dL',
    res: [rx(`\\b(?:glic[eé]mia capilar|glicose capilar|BMT|pesquisa de glic[eé]mia)${SEP}${CMP}${N}\\s*(mg\\/dL|mmol\\/L)`)],
    read: (m) => [`${m[1] || ''}${m[2]}`, m[3]],
    writes: ['glicemia capilar 58 mg/dL', 'glicémia capilar de 320 mg/dL', 'BMT 4,2 mmol/L'],
  },
  {
    id: 'diurese', key: 'Diurese', label: 'Diurese', group: 'cabeceira', ic: 'drop-simple', unit: 'mL/kg/h',
    res: [rx(`\\b(?:diurese|débito urinário|poliúria|oligúria)${GAP}\\(?\\s*${CMP}${N}\\s*(mL\\/kg\\/h|mL\\/h|mL\\/24\\s?h|L\\/dia|L\\/24\\s?h|mL\\/dia)`)],
    read: (m) => [`${m[1] || ''}${m[2]}`, m[3]],
    writes: ['diurese 0,3 mL/kg/h', 'débito urinário de 400 mL/24h', 'poliúria (>3 L/dia)'],
  },

  /* ---------- antropometria ---------- */
  {
    id: 'peso', key: 'Peso', label: 'Peso', group: 'corpo', ic: 'scales', unit: 'kg',
    res: [rx(`\\b(?:peso|pesa)${SEP}${N}\\s*kg\\b`)],
    read: (m) => [m[1], 'kg'],
    writes: ['peso 70 kg', 'pesa 82 kg', 'peso de 54,5 kg'],
  },
  {
    id: 'altura', key: 'Altura', label: 'Altura', group: 'corpo', ic: 'ruler', unit: 'm',
    res: [rx(`\\b(?:altura|estatura|mede)${SEP}${N}\\s*(m|cm)\\b`)],
    read: (m) => [m[1], m[2]],
    writes: ['altura 1,70 m', 'estatura de 158 cm', 'mede 1,82 m'],
  },
  {
    id: 'imc', key: 'IMC', label: 'Índice de massa corporal', group: 'corpo', ic: 'person-simple', unit: 'kg/m²',
    res: [rx(`(?:\\bIMC|índice de massa corporal)${SEP}${N}\\s*(?:kg\\/m[²2])?`)],
    read: (m) => [m[1], 'kg/m²'],
    writes: ['IMC 32 kg/m²', 'índice de massa corporal de 17,8 kg/m2'],
    ref: { short: '18,5–24,9 kg/m²', text: 'Baixo peso < 18,5; normal 18,5–24,9; excesso de peso 25,0–29,9; obesidade ≥ 30 (classes I, II, III a partir de 30, 35 e 40) kg/m².', src: 'who' },
  },
  {
    id: 'pabd', key: 'P. abd.', label: 'Perímetro abdominal', group: 'corpo', ic: 'circle-dashed', unit: 'cm',
    res: [rx(`\\b(?:perímetro|circunferência) (?:abdominal|da cintura)${SEP}${N}\\s*cm\\b`)],
    read: (m) => [m[1], 'cm'],
    writes: ['perímetro abdominal 102 cm', 'circunferência da cintura de 88 cm'],
  },

  /* ---------- análises escritas no texto ---------- */
  ...[
    ['hb', 'Hb', 'Hemoglobina', 'drop', '\\bHb(?!A1c)|hemoglobina(?! glicada)', '(g\\/dL|g\\/L)', ['Hb 9,8 g/dL', 'hemoglobina de 7,2 g/dL']],
    ['leuc', 'Leuc.', 'Leucócitos', 'shield-plus', 'leucócitos|leucocitose(?: de)?|GB', '(\\/µL|\\/uL|\\/mm[³3]|×\\s?10[⁹9]\\/L|x\\s?10\\^?9\\/L|G\\/L)', ['leucócitos 15 000/µL', 'leucocitose de 18 x10^9/L']],
    ['plaq', 'Plaq.', 'Plaquetas', 'drop-half-bottom', 'plaquetas|trombocitopenia(?: de)?', '(\\/µL|\\/uL|\\/mm[³3]|×\\s?10[⁹9]\\/L|x\\s?10\\^?9\\/L|G\\/L)', ['plaquetas 85 000/µL']],
    ['na', 'Na⁺', 'Sódio', 'atom', 'Na\\+|Na⁺|sódio(?: sérico| plasmático)?|natremia', '(mEq\\/L|mmol\\/L)', ['Na⁺ 128 mEq/L', 'sódio sérico de 152 mmol/L']],
    ['k', 'K⁺', 'Potássio', 'atom', 'K\\+|K⁺|potássio(?: sérico| plasmático)?|calemia|caliemia', '(mEq\\/L|mmol\\/L)', ['K⁺ 6,8 mEq/L', 'potássio de 2,9 mmol/L']],
    ['cl', 'Cl⁻', 'Cloro', 'atom', 'Cl-|Cl⁻|cloro(?: sérico)?|cloremia', '(mEq\\/L|mmol\\/L)', ['Cl⁻ 110 mEq/L']],
    ['hco3', 'HCO₃⁻', 'Bicarbonato', 'atom', 'HCO3-?|HCO₃⁻?|bicarbonato(?: sérico)?', '(mEq\\/L|mmol\\/L)', ['HCO₃⁻ 10 mEq/L', 'bicarbonato de 14 mmol/L']],
    ['ca', 'Ca²⁺', 'Cálcio', 'atom', 'Ca²⁺|Ca2\\+|Ca\\+\\+|cálcio(?: sérico| total| ionizado)?|calcemia', '(mg\\/dL|mmol\\/L|mg\\/24\\s?h|mg\\/dia)', ['cálcio total 11,2 mg/dL', 'excreção urinária de Ca²⁺ de 380 mg/24h']],
    ['creat', 'Creat.', 'Creatinina', 'flask', 'creatinina(?: sérica| plasmática)?|Cr\\b', '(mg\\/dL|µmol\\/L|umol\\/L)', ['creatinina 2,0 mg/dL', 'creatinina sérica de 1,4 mg/dL']],
    ['ureia', 'Ureia', 'Ureia', 'flask', 'ureia', '(mg\\/dL|mmol\\/L)', ['ureia 120 mg/dL']],
    ['bun', 'BUN', 'Azoto ureico (BUN)', 'flask', 'BUN', '(mg\\/dL)', ['BUN 56 mg/dL']],
    ['prot', 'Proteinúria', 'Proteinúria', 'flask', 'proteinúria', '(g\\/dia|g\\/24\\s?h|mg\\/24\\s?h|mg\\/dL|mg\\/g)', ['proteinúria maciça (>3,5 g/dia)', 'proteinúria de 500 mg/24h']],
    ['osm', 'Osm', 'Osmolaridade', 'flask', 'osmolaridade|osmolalidade', '(mOsm\\/L|mOsm\\/kg)', ['osmolaridade plasmática de 298 mOsm/L', 'osmolalidade urinária 800 mOsm/kg']],
    ['glic', 'Glicemia', 'Glicemia', 'drop-half', 'glic[eé]mia(?! capilar)(?: em jejum| plasmática)?|glicose(?! capilar)(?: plasmática| sérica)?', '(mg\\/dL|mmol\\/L)', ['glicemia em jejum de 132 mg/dL', 'glicose plasmática 7,8 mmol/L']],
    ['hba1c', 'HbA1c', 'Hemoglobina glicada', 'drop-half', 'HbA1c|hemoglobina glicada|A1c', '(%)', ['HbA1c 8,2%']],
    ['pcr', 'PCR', 'Proteína C reativa', 'fire', 'PCR|proteína C reativa', '(mg\\/dL|mg\\/L)', ['PCR 12 mg/dL', 'proteína C reativa de 85 mg/L']],
    ['lact', 'Lactato', 'Lactato', 'test-tube', 'lactatos?', '(mmol\\/L|mg\\/dL)', ['lactato 4,1 mmol/L']],
    ['tropo', 'Troponina', 'Troponina', 'heart-half', 'troponina(?: I| T)?(?: de alta sensibilidade)?|hs-?cTn[IT]', '(ng\\/L|ng\\/mL|pg\\/mL)', ['troponina I de alta sensibilidade 250 ng/L']],
    ['tsh', 'TSH', 'TSH', 'test-tube', 'TSH', '(mUI\\/L|µUI\\/mL|uUI\\/mL|mU\\/L)', ['TSH 0,1 mUI/L']],
    ['paco2', 'PaCO₂', 'Pressão parcial de CO₂', 'wind', 'Pa?CO[₂2]', '(mm\\s?Hg|kPa)', ['PaCO₂ 28 mmHg']],
    ['pao2', 'PaO₂', 'Pressão parcial de O₂', 'wind', 'PaO[₂2]|pO[₂2]', '(mm\\s?Hg|kPa)', ['PaO₂ 58 mmHg']],
  ].map(([id, key, label, ic, names, units, writes]) => ({
    id, key, label, group: 'analises', ic,
    res: [rx(`\\b(?:${names})${GAP}${CMP}(\\d{1,3}(?:[  .]\\d{3})*(?:[.,]\\d+)?)\\s*${units}`)],
    read: (m) => [`${m[1] ? m[1].trim() : ''}${m[2]}`, m[3].replace(/\s/g, '').replace(/^\//, '/')],
    writes,
  })),
  {
    id: 'ph', key: 'pH', label: 'pH', group: 'analises', ic: 'test-tube', unit: '',
    res: [rx(`\\bpH(?:\\s+(?:arterial|venoso|sanguíneo))?${SEP}(7[.,]\\d{1,2}|6[.,]\\d{1,2})\\b`)],
    read: (m) => [m[1], ''],
    writes: ['pH 7,10', 'pH arterial de 7,32'],
  },
];

/** Contexto antes do valor que muda o sentido (urina, plasma). */
function contextNote(text, start) {
  const before = text.slice(Math.max(0, start - 40), start).toLowerCase();
  if (/urin|urinári/.test(before)) return 'urina';
  if (/plasm/.test(before)) return 'plasma';
  return null;
}

/**
 * Lê os valores clínicos de um texto. Devolve um por parâmetro (o primeiro que
 * aparece), pela ordem do texto, sem sobreposições.
 */
export function findMetrics(text) {
  if (!text) return [];
  const found = [];
  const taken = [];
  const overlaps = (a, b) => taken.some(([x, y]) => a < y && b > x);
  for (const m of METRICS) {
    for (let i = 0; i < m.res.length; i++) {
      const re = new RegExp(m.res[i].source, `${m.res[i].flags}g`);
      let hit = null;
      for (const mt of text.matchAll(re)) {
        const s = mt.index, e = s + mt[0].length;
        if (overlaps(s, e)) continue;
        const r = m.read(mt, i);
        if (!r) continue;
        hit = { mt, r, s, e };
        break;
      }
      if (hit) {
        const [value, unit, note] = hit.r;
        const ctx = m.group === 'analises' ? contextNote(text, hit.s) : null;
        found.push({ ...m, value, unit, note: note || ctx || null, raw: hit.mt[0], start: hit.s, end: hit.e });
        taken.push([hit.s, hit.e]);
        break;
      }
    }
  }
  return found.sort((a, b) => a.start - b.start);
}

/** Lê um exemplo de escrita (para o índice e para testes). */
export function readExample(metric, example) {
  for (let i = 0; i < metric.res.length; i++) {
    const mt = example.match(metric.res[i]);
    if (mt) { const r = metric.read(mt, i); if (r) return { value: r[0], unit: r[1], note: r[2] || null }; }
  }
  return null;
}
