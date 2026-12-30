export type ZodiacSignKey =
  | "aries"
  | "tauro"
  | "geminis"
  | "cancer"
  | "leo"
  | "virgo"
  | "libra"
  | "escorpio"
  | "sagitario"
  | "capricornio"
  | "acuario"
  | "piscis";

export interface MonthlyForecast {
  month: string;
  focus: string;
  love: string;
  work: string;
  advice: string;
}

export interface ZodiacProfile {
  key: ZodiacSignKey;
  name: string;
  symbol: string;
  dateRange: string;
  element: "Fuego" | "Tierra" | "Aire" | "Agua";
  ruler: string;
  traits: [string, string, string];
  luckyColors: string;
  luckyNumbers: string;
  yearlyOverview: string;
  mantra: string;
  months: MonthlyForecast[];
}

interface SignSeed {
  key: ZodiacSignKey;
  name: string;
  symbol: string;
  dateRange: string;
  element: "Fuego" | "Tierra" | "Aire" | "Agua";
  ruler: string;
  traits: [string, string, string];
  luckyColors: string;
  luckyNumbers: string;
  yearlyOverview: string;
  mantra: string;
  strengthVerb: string;
  loveTone: string;
  workTone: string;
  focusShifts: [
    string,
    string,
    string,
    string,
    string,
    string,
    string,
    string,
    string,
    string,
    string,
    string
  ];
}

const MONTHS_ES = [
  "Enero",
  "Febrero",
  "Marzo",
  "Abril",
  "Mayo",
  "Junio",
  "Julio",
  "Agosto",
  "Septiembre",
  "Octubre",
  "Noviembre",
  "Diciembre",
] as const;

const ELEMENT_NUANCES: Record<
  ZodiacProfile["element"],
  { energy: string; loveKey: string; moneyKey: string; selfCare: string }
> = {
  Fuego: {
    energy: "tu fuego interior y capacidad de iniciativa",
    loveKey: "la pasión sincera y los gestos valientes",
    moneyKey: "liderar propuestas audaces sin dispersarte",
    selfCare: "canalizar tu impulso con actividad física y pausas conscientes",
  },
  Tierra: {
    energy: "tu constancia práctica y visión a largo plazo",
    loveKey: "la lealtad cotidiana y la estabilidad emocional",
    moneyKey: "consolidar ingresos, ordenar tus finanzas y construir activos reales",
    selfCare: "descansar el cuerpo, nutrirte bien y disfrutar pequeños placeres",
  },
  Aire: {
    energy: "tu claridad mental, creatividad y poder de comunicación",
    loveKey: "las conversaciones honestas y la complicidad intelectual",
    moneyKey: "crear alianzas estratégicas, aprender habilidades y diversificar ideas",
    selfCare: "desconectar del exceso de pantallas y despejar la mente",
  },
  Agua: {
    energy: "tu intuición profunda y sensibilidad emocional",
    loveKey: "la empatía genuina y los vínculos con propósito real",
    moneyKey: "confiar en tu instinto para detectar oportunidades discretas",
    selfCare: "proteger tus límites emocionales y regalarte espacios de calma",
  },
};

const MONTHLY_BLUEPRINTS: {
  love: (s: SignSeed, el: (typeof ELEMENT_NUANCES)[ZodiacProfile["element"]]) => string;
  work: (s: SignSeed, el: (typeof ELEMENT_NUANCES)[ZodiacProfile["element"]]) => string;
  advice: (s: SignSeed, el: (typeof ELEMENT_NUANCES)[ZodiacProfile["element"]]) => string;
}[] = [
  // Enero
  {
    love: (s, el) =>
      `Arrancas el año con claridad afectiva. Es un mes ideal para definir qué deseas construir en tus vínculos desde ${el.loveKey}. Si estás en pareja, conversen sobre metas compartidas; si estás soltero, una conexión afín a tu estilo ${s.loveTone} despertará tu interés.`,
    work: (s, el) =>
      `Enero favorece la planificación estratégica. Pon por escrito tus tres metas financieras prioritarias y enfócate en ${el.moneyKey}. Tu perfil ${s.workTone} te permitirá destacar desde las primeras semanas.`,
    advice: (s, el) =>
      `Aprovecha ${el.energy} para sembrar hábitos sostenibles. Evita querer resolver todo en un día: constancia supera a velocidad.`,
  },
  // Febrero
  {
    love: (s, el) =>
      `Las emociones toman protagonismo y te invitan a expresar lo que sientes sin rodeos. ${el.loveKey.charAt(0).toUpperCase() + el.loveKey.slice(1)} abrirá puertas a momentos memorables y reconciliaciones sinceras.`,
    work: (s) =>
      `Buen momento para revisar presupuestos, ajustar precios o renegociar acuerdos pendientes. Una colaboración inesperada puede multiplicar tus resultados si confías en tu capacidad para ${s.strengthVerb}.`,
    advice: (_s, el) =>
      `Escucha antes de reaccionar y prioriza ${el.selfCare}. La serenidad será tu mejor ventaja competitiva en febrero.`,
  },
  // Marzo
  {
    love: (s) =>
      `Se activa una energía de renovación que disipa dudas recientes. Tu autenticidad y tu forma ${s.loveTone} de vincularte atraerán personas que valoran tu esencia real.`,
    work: (s, el) =>
      `Marzo trae movimiento acelerado: propuestas, mensajes o proyectos que parecían detenidos comienzan a avanzar. Aprovecha para ${el.moneyKey} y cerrar pendientes importantes.`,
    advice: (s) =>
      `Atrévete a dar ese paso que vienes postergando. Como ${s.name}, tu intuición ya te señaló el camino correcto.`,
  },
  // Abril
  {
    love: (_s, el) =>
      `Un mes para fortalecer la confianza mutua y disfrutar planes distintos a la rutina. Cultiva ${el.loveKey} y deja atrás viejos malentendidos que ya cumplieron su ciclo.`,
    work: (s) =>
      `Tu talento para ${s.strengthVerb} llama la atención de clientes, colegas o personas influyentes. Es una ventana excelente para presentar nuevas ideas y optimizar tu flujo de ingresos.`,
    advice: (_s, el) =>
      `Mantén un equilibrio sano entre ambición y descanso; ${el.selfCare} te ayudará a sostener un gran ritmo.`,
  },
  // Mayo
  {
    love: (s) =>
      `La armonía regresa a tu plano personal. Si buscas estabilidad, mayo te regala señales claras; tu energía ${s.loveTone} crea espacios cálidos y conversaciones reveladoras.`,
    work: (s, el) =>
      `Periodo muy fértil para cosechar avances de lo sembrado en el primer trimestre. Revisa tus números con lupa y dedica tiempo a ${el.moneyKey} con una visión ${s.workTone}.`,
    advice: (_s, el) =>
      `Agradece lo avanzado y protege ${el.energy} de distracciones menores o compromisos que no te suman.`,
  },
  // Junio
  {
    love: (_s, el) =>
      `Mitad de año con aire fresco en el corazón. Es el momento perfecto para renovar acuerdos afectivos, planear una escapada o abrirte a conocer gente nueva desde ${el.loveKey}.`,
    work: (s) =>
      `Se abre una etapa de aprendizaje y expansión. Invertir en una herramienta, formación o mejora de tu oferta te dará resultados visibles en el segundo semestre gracias a tu enfoque ${s.workTone}.`,
    advice: (s) =>
      `Haz un balance honesto de tus primeros seis meses: quédate con lo que funciona y simplifica el resto con la sabiduría propia de ${s.name}.`,
  },
  // Julio
  {
    love: (s) =>
      `Julio profundiza los lazos familiares y afectivos. Un gesto sencillo pero sincero tendrá más impacto que mil promesas; deja brillar tu sensibilidad ${s.loveTone}.`,
    work: (s, el) =>
      `Mes estratégico para ordenar procesos internos y preparar el terreno de crecimiento. Confía en ${el.moneyKey} y no subestimes el valor de tus contactos actuales.`,
    advice: (_s, el) =>
      `Cuida tu descanso emocional y físico: practicar ${el.selfCare} recargará por completo tu claridad mental.`,
  },
  // Agosto
  {
    love: (_s, el) =>
      `Energía vibrante y magnética a tu alrededor. Te sentirás con más seguridad personal, lo que potencia ${el.loveKey} y atrae miradas, admiración y planes inspiradores.`,
    work: (s) =>
      `Agosto premia la visibilidad: muestra tu trabajo, lanza esa oferta o lidera una iniciativa importante. Tu habilidad para ${s.strengthVerb} abre una oportunidad financiera muy favorable.`,
    advice: (s, el) =>
      `Confía en ${el.energy} y no dejes que la duda frene tu impulso; este es uno de los meses más luminosos para ${s.name}.`,
  },
  // Septiembre
  {
    love: (s) =>
      `Tiempo de madurez y decisiones claras en el amor. Las relaciones sólidas se afianzan con proyectos concretos y tu estilo ${s.loveTone} genera seguridad y respeto.`,
    work: (s, el) =>
      `Septiembre favorece el orden, la productividad y los acuerdos bien estructurados. Es excelente para ${el.moneyKey}, cerrar tratos y ajustar detalles que eleven la calidad de lo que entregas.`,
    advice: (_s, el) =>
      `La disciplina amable será tu mejor aliada. Organiza tu agenda dejando espacio para ${el.selfCare}.`,
  },
  // Octubre
  {
    love: (_s, el) =>
      `Un mes magnético para la conexión profunda y la diplomacia. Resolverás cualquier diferencia con elegancia si te apoyas en ${el.loveKey} y escuchas desde la calma.`,
    work: (s) =>
      `Alianzas, recomendaciones y nuevos clientes llegan con fuerza. Tu reputación ${s.workTone} empieza a trabajar a tu favor; aprovecha para negociar condiciones más rentables.`,
    advice: (s) =>
      `Evalúa cada propuesta con calma y elige calidad sobre cantidad: tu criterio como ${s.name} estará especialmente afinado.`,
  },
  // Noviembre
  {
    love: (s) =>
      `Noviembre te invita a soltar cargas del pasado y vivir tus afectos con mayor libertad. Una charla sincera te devolverá ligereza y fortalecerá tu manera ${s.loveTone} de amar.`,
    work: (s, el) =>
      `Excelente cierre comercial y financiero. Es un mes ideal para impulsar ventas, concretar cobros pendientes y aplicar ${el.moneyKey} antes de la recta final del año.`,
    advice: (_s, el) =>
      `Mantén el foco en lo esencial y cuida ${el.energy}: pequeños ajustes ahora marcarán una gran diferencia en diciembre.`,
  },
  // Diciembre
  {
    love: (_s, el) =>
      `Cierras el año rodeado de calidez, gratitud y momentos significativos. Comparte tiempo de calidad con quienes más quieres celebrando desde ${el.loveKey}.`,
    work: (s) =>
      `Diciembre trae reconocimiento a tu esfuerzo anual y claridad sobre tu próximo gran salto. Reserva una parte de tus ingresos y celebra todo lo que lograste al ${s.strengthVerb}.`,
    advice: (s, el) =>
      `Regálate paz, celebra tus victorias y visualiza el próximo ciclo con la confianza intacta de ${s.name}. Prioriza ${el.selfCare}.`,
  },
];

const SIGN_SEEDS: Record<ZodiacSignKey, SignSeed> = {
  aries: {
    key: "aries",
    name: "Aries",
    symbol: "♈",
    dateRange: "21 de marzo - 19 de abril",
    element: "Fuego",
    ruler: "Marte",
    traits: ["Valiente", "Pionero", "Decidido"],
    luckyColors: "Rojo carmesí, dorado y blanco",
    luckyNumbers: "1, 9, 17, 24",
    yearlyOverview:
      "Un año de conquista personal y decisiones valientes. Tu iniciativa natural abre caminos nuevos en lo profesional y te impulsa a vivir vínculos más auténticos y apasionados.",
    mantra: "Mi coraje abre puertas y mi enfoque convierte cada impulso en logro real.",
    strengthVerb: "abrir caminos con determinación",
    loveTone: "apasionada y directa",
    workTone: "audaz y ejecutiva",
    focusShifts: [
      "Visión clara y arranque con propósito",
      "Alineación emocional y estrategia",
      "Renovación personal y empuje",
      "Protagonismo y nuevas conquistas",
      "Consolidación financiera inteligente",
      "Expansión de ideas y contactos",
      "Equilibrio entre hogar y ambición",
      "Brillo creativo y liderazgo",
      "Orden productivo y precisión",
      "Alianzas clave y acuerdos justos",
      "Transformación y cierre rentable",
      "Celebración y nueva meta mayor",
    ],
  },
  tauro: {
    key: "tauro",
    name: "Tauro",
    symbol: "♉",
    dateRange: "20 de abril - 20 de mayo",
    element: "Tierra",
    ruler: "Venus",
    traits: ["Perseverante", "Leal", "Práctico"],
    luckyColors: "Verde esmeralda, crema y terracota",
    luckyNumbers: "2, 6, 14, 28",
    yearlyOverview:
      "Un ciclo diseñado para materializar estabilidad, bienestar y crecimiento financiero constante. Cada paso paciente que des este año dejará bases duraderas.",
    mantra: "Construyo abundancia con calma, disfrute y pasos firmes cada día.",
    strengthVerb: "transformar ideas en resultados tangibles",
    loveTone: "cálida, fiel y protectora",
    workTone: "metódica y confiable",
    focusShifts: [
      "Bases sólidas y metas financieras",
      "Bienestar emocional y acuerdos",
      "Nuevas fuentes de crecimiento",
      "Claridad interior antes del salto",
      "Mes de poder y abundancia personal",
      "Valoración de tu talento y recursos",
      "Comunicación cercana y alianzas",
      "Armonía en el hogar y creatividad",
      "Productividad y cosecha estable",
      "Equilibrio en rutinas y bienestar",
      "Sociedades sólidas y cierre fuerte",
      "Disfrute, gratitud y proyección",
    ],
  },
  geminis: {
    key: "geminis",
    name: "Géminis",
    symbol: "♊",
    dateRange: "21 de mayo - 20 de junio",
    element: "Aire",
    ruler: "Mercurio",
    traits: ["Ingenioso", "Versátil", "Comunicativo"],
    luckyColors: "Amarillo solar, azul cielo y plata",
    luckyNumbers: "3, 5, 12, 23",
    yearlyOverview:
      "Un año brillante para comunicar, aprender, diversificar ingresos y rodearte de personas estimulantes. Tu agilidad mental será la llave de tus mejores oportunidades.",
    mantra: "Mi mente clara y mi palabra certera atraen oportunidades extraordinarias.",
    strengthVerb: "conectar ideas, personas y soluciones",
    loveTone: "chispeante y comunicativa",
    workTone: "creativa y estratégica",
    focusShifts: [
      "Enfoque mental y proyectos nuevos",
      "Aprendizaje y visión expandida",
      "Visibilidad profesional en alza",
      "Redes de apoyo y colaboraciones",
      "Intuición creativa y preparación",
      "Renacimiento y protagonismo total",
      "Monetización de tus talentos",
      "Comunicación influyente y viajes",
      "Orden en el hogar y prioridades",
      "Romance, arte y disfrute",
      "Eficiencia y metas cumplidas",
      "Alianzas brillantes de cierre",
    ],
  },
  cancer: {
    key: "cancer",
    name: "Cáncer",
    symbol: "♋",
    dateRange: "21 de junio - 22 de julio",
    element: "Agua",
    ruler: "Luna",
    traits: ["Intuitivo", "Protector", "Sensible"],
    luckyColors: "Blanco perla, azul marino y plateado",
    luckyNumbers: "2, 7, 16, 29",
    yearlyOverview:
      "Un año de florecimiento emocional y prosperidad construida desde el corazón. Al honrar tu intuición y cuidar tus límites, atraerás bienestar genuino en amor y trabajo.",
    mantra: "Confío en mi intuición; lo que cuido con amor florece en abundancia.",
    strengthVerb: "crear confianza y leer cada momento con intuición",
    loveTone: "profunda, tierna y sincera",
    workTone: "intuitiva y comprometida",
    focusShifts: [
      "Acuerdos afectivos y nuevos pactos",
      "Renovación financiera compartida",
      "Horizontes nuevos y aprendizaje",
      "Reconocimiento en tu vocación",
      "Amistades clave y metas grupales",
      "Pausa intuitiva y preparación",
      "Mes de renacimiento y liderazgo",
      "Abundancia y estabilidad económica",
      "Expresión clara y nuevos contactos",
      "Calidez familiar y bases firmes",
      "Pasión creativa y disfrute",
      "Cierre ordenado y gratitud",
    ],
  },
  leo: {
    key: "leo",
    name: "Leo",
    symbol: "♌",
    dateRange: "23 de julio - 22 de agosto",
    element: "Fuego",
    ruler: "Sol",
    traits: ["Carismático", "Generoso", "Creativo"],
    luckyColors: "Dorado, ámbar y púrpura real",
    luckyNumbers: "1, 8, 19, 27",
    yearlyOverview:
      "Un año para brillar sin pedir permiso, asumir proyectos de mayor impacto y vivir el amor con plenitud. Tu autenticidad inspirará puertas abiertas y reconocimiento.",
    mantra: "Brillo con generosidad, liderazgo y certeza en mi propio valor.",
    strengthVerb: "inspirar confianza y liderar con carisma",
    loveTone: "magnética, noble y apasionada",
    workTone: "visible y de alto impacto",
    focusShifts: [
      "Hábitos de éxito y energía vital",
      "Vínculos auténticos y alianzas",
      "Transformación financiera positiva",
      "Expansión, estudios y visión global",
      "Cima profesional y reconocimiento",
      "Comunidad, proyectos y futuro",
      "Recarga interior antes de brillar",
      "Mes estelar de poder y logros",
      "Ingresos sólidos y organización",
      "Ideas brillantes y negociaciones",
      "Calidez en casa y estabilidad",
      "Alegría, romance y celebración",
    ],
  },
  virgo: {
    key: "virgo",
    name: "Virgo",
    symbol: "♍",
    dateRange: "23 de agosto - 22 de septiembre",
    element: "Tierra",
    ruler: "Mercurio",
    traits: ["Analítico", "Dedicado", "Detallista"],
    luckyColors: "Verde oliva, beige arena y azul acero",
    luckyNumbers: "4, 5, 15, 26",
    yearlyOverview:
      "Un año de maestría, mejoras inteligentes y recompensas concretas por tu dedicación. Al soltar el perfeccionismo excesivo, disfrutarás resultados aún mayores.",
    mantra: "Mi claridad y dedicación crean orden, salud y prosperidad sostenible.",
    strengthVerb: "perfeccionar procesos y resolver con inteligencia",
    loveTone: "atenta, leal y genuina",
    workTone: "precisa y altamente efectiva",
    focusShifts: [
      "Creatividad práctica y disfrute",
      "Rutinas saludables y productividad",
      "Armonía en pareja y acuerdos",
      "Finanzas estratégicas y ahorro",
      "Nuevos aprendizajes y expansión",
      "Ascenso y prestigio profesional",
      "Conexiones valiosas y proyectos",
      "Descanso sabio y claridad",
      "Mes de renovación y poder personal",
      "Crecimiento económico tangible",
      "Comunicación clara y cierres",
      "Paz en el hogar y balance feliz",
    ],
  },
  libra: {
    key: "libra",
    name: "Libra",
    symbol: "♎",
    dateRange: "23 de septiembre - 22 de octubre",
    element: "Aire",
    ruler: "Venus",
    traits: ["Diplomático", "Estético", "Equilibrado"],
    luckyColors: "Rosa cuarzo, azul pastel y marfil",
    luckyNumbers: "6, 9, 18, 24",
    yearlyOverview:
      "Un año de armonía inteligente, alianzas ganadoras y decisiones tomadas desde tu propio centro. Tu encanto natural y sentido de justicia abrirán puertas clave.",
    mantra: "Elijo con equilibrio, atraigo relaciones sanas y prospero en armonía.",
    strengthVerb: "crear acuerdos ganar-ganar con elegancia",
    loveTone: "romántica, armoniosa y considerada",
    workTone: "diplomática y estratégica",
    focusShifts: [
      "Armonía en casa y claridad personal",
      "Romance, arte y nuevas ilusiones",
      "Orden laboral y bienestar diario",
      "Alianzas clave y compromisos",
      "Recursos compartidos e inversión",
      "Viajes, formación y horizonte amplio",
      "Éxito visible y liderazgo sereno",
      "Proyectos colectivos con futuro",
      "Introspección y cierre de ciclos",
      "Mes de esplendor y nuevas metas",
      "Abundancia y valor personal",
      "Encuentros felices y buena comunicación",
    ],
  },
  escorpio: {
    key: "escorpio",
    name: "Escorpio",
    symbol: "♏",
    dateRange: "23 de octubre - 21 de noviembre",
    element: "Agua",
    ruler: "Plutón",
    traits: ["Magnético", "Estratégico", "Resiliente"],
    luckyColors: "Borgoña, negro elegante y dorado oscuro",
    luckyNumbers: "8, 11, 20, 29",
    yearlyOverview:
      "Un año de transformación poderosa y avance silencioso pero imparable. Tu capacidad para reinventarte te llevará a conquistar metas profundas en amor y finanzas.",
    mantra: "Me reinvento con poder, enfoco mi energía y conquisto lo que decido.",
    strengthVerb: "ver más allá de lo evidente y transformar retos en poder",
    loveTone: "intensa, leal y transformadora",
    workTone: "estratégica y determinante",
    focusShifts: [
      "Ideas agudas y decisiones firmes",
      "Fortalecimiento del hogar y raíces",
      "Pasión creativa y magnetismo",
      "Disciplina diaria y alto rendimiento",
      "Vínculos profundos y sinceridad",
      "Renovación financiera inteligente",
      "Expansión mental y nuevos horizontes",
      "Logro profesional destacado",
      "Redes estratégicas y metas altas",
      "Preparación silenciosa y estrategia",
      "Mes de poder, renacimiento y logro",
      "Cosecha financiera y plenitud",
    ],
  },
  sagitario: {
    key: "sagitario",
    name: "Sagitario",
    symbol: "♐",
    dateRange: "22 de noviembre - 21 de diciembre",
    element: "Fuego",
    ruler: "Júpiter",
    traits: ["Optimista", "Visionario", "Aventurero"],
    luckyColors: "Azul índigo, violeta y naranja cálido",
    luckyNumbers: "3, 9, 14, 21",
    yearlyOverview:
      "Un año de expansión, aprendizajes memorables y nuevas oportunidades más allá de tu zona habitual. Tu optimismo acompañado de buena estrategia multiplicará resultados.",
    mantra: "Avanzo con fe, visión amplia y alegría hacia horizontes más grandes.",
    strengthVerb: "visualizar oportunidades grandes y contagiar entusiasmo",
    loveTone: "libre, honesta y entusiasta",
    workTone: "visionaria y expansiva",
    focusShifts: [
      "Finanzas ordenadas y valor propio",
      "Mensajes clave y nuevas ideas",
      "Estabilidad familiar y refugio",
      "Alegría, romance y creatividad",
      "Mejora de hábitos y productividad",
      "Compromisos claros y alianzas",
      "Inversiones sabias y transformación",
      "Viajes, estudios y gran visión",
      "Impulso profesional y metas altas",
      "Amistades valiosas y comunidad",
      "Recarga espiritual y enfoque",
      "Mes estelar de expansión y triunfo",
    ],
  },
  capricornio: {
    key: "capricornio",
    name: "Capricornio",
    symbol: "♑",
    dateRange: "22 de diciembre - 19 de enero",
    element: "Tierra",
    ruler: "Saturno",
    traits: ["Disciplinado", "Ambicioso", "Confiable"],
    luckyColors: "Gris grafito, verde bosque y dorado",
    luckyNumbers: "4, 8, 13, 22",
    yearlyOverview:
      "Un año de ascenso merecido, solidez financiera y respeto profesional. Tu disciplina construye resultados duraderos mientras abres más espacio para el disfrute personal.",
    mantra: "Cada paso constante me acerca a la cima con solidez y paz interior.",
    strengthVerb: "planificar con maestría y cumplir metas ambiciosas",
    loveTone: "leal, madura y comprometida",
    workTone: "estructurada y de gran alcance",
    focusShifts: [
      "Mes de poder y nuevas metas anuales",
      "Crecimiento económico y recursos",
      "Negociaciones inteligentes y claridad",
      "Equilibrio en casa y bienestar",
      "Creatividad, disfrute y romance",
      "Eficiencia laboral y salud",
      "Alianzas sólidas y acuerdos",
      "Estrategia financiera profunda",
      "Expansión, estudios y visión",
      "Reconocimiento y cima profesional",
      "Alianzas influyentes y futuro",
      "Balance sabio y cierre victorioso",
    ],
  },
  acuario: {
    key: "acuario",
    name: "Acuario",
    symbol: "♒",
    dateRange: "20 de enero - 18 de febrero",
    element: "Aire",
    ruler: "Urano",
    traits: ["Innovador", "Independiente", "Visionario"],
    luckyColors: "Azul eléctrico, turquesa y plateado",
    luckyNumbers: "4, 7, 11, 25",
    yearlyOverview:
      "Un año de innovación, libertad creativa y saltos inesperados a tu favor. Atreverte a pensar distinto será precisamente lo que te diferencie y haga crecer.",
    mantra: "Mi originalidad es mi fortaleza; creo futuro con libertad y propósito.",
    strengthVerb: "innovar y encontrar soluciones fuera de lo común",
    loveTone: "auténtica, fresca y cómplice",
    workTone: "innovadora y disruptiva",
    focusShifts: [
      "Cierre de pendientes y visión nueva",
      "Mes de renacimiento y autenticidad",
      "Finanzas inteligentes e independencia",
      "Comunicación creativa y proyectos",
      "Armonía en el hogar y calma",
      "Amor ligero, arte e inspiración",
      "Rutinas modernas y productividad",
      "Conexiones clave y sociedad",
      "Renovación de metas y recursos",
      "Aprendizaje, viajes y expansión",
      "Logro profesional original",
      "Comunidad, celebraciones y futuro",
    ],
  },
  piscis: {
    key: "piscis",
    name: "Piscis",
    symbol: "♓",
    dateRange: "19 de febrero - 20 de marzo",
    element: "Agua",
    ruler: "Neptuno",
    traits: ["Empático", "Creativo", "Soñador"],
    luckyColors: "Lavanda, aguamarina y blanco perla",
    luckyNumbers: "3, 7, 12, 27",
    yearlyOverview:
      "Un año de inspiración profunda convertida en hechos concretos. Tu sensibilidad, guiada por pasos prácticos, abrirá puertas mágicas en el amor y tu vocación.",
    mantra: "Uno mi intuición con acción serena y hago realidad mis sueños.",
    strengthVerb: "inspirar empatía y transformar sensibilidad en creación",
    loveTone: "romántica, comprensiva y profunda",
    workTone: "creativa e inspiradora",
    focusShifts: [
      "Proyectos con propósito y amigos",
      "Introspección fértil y claridad",
      "Mes de renacimiento y magia personal",
      "Prosperidad y valorización propia",
      "Expresión creativa y buenas noticias",
      "Calidez familiar y paz interior",
      "Romance inspirado y disfrute",
      "Orden práctico y bienestar diario",
      "Vínculos sanos y acuerdos claros",
      "Transformación positiva y recursos",
      "Horizontes nuevos y confianza",
      "Reconocimiento y cierre luminoso",
    ],
  },
};

function buildProfile(seed: SignSeed): ZodiacProfile {
  const el = ELEMENT_NUANCES[seed.element];
  const months: MonthlyForecast[] = MONTHS_ES.map((month, idx) => ({
    month,
    focus: seed.focusShifts[idx],
    love: MONTHLY_BLUEPRINTS[idx].love(seed, el),
    work: MONTHLY_BLUEPRINTS[idx].work(seed, el),
    advice: MONTHLY_BLUEPRINTS[idx].advice(seed, el),
  }));

  return {
    key: seed.key,
    name: seed.name,
    symbol: seed.symbol,
    dateRange: seed.dateRange,
    element: seed.element,
    ruler: seed.ruler,
    traits: seed.traits,
    luckyColors: seed.luckyColors,
    luckyNumbers: seed.luckyNumbers,
    yearlyOverview: seed.yearlyOverview,
    mantra: seed.mantra,
    months,
  };
}

export function getZodiacProfileByKey(key: ZodiacSignKey): ZodiacProfile {
  return buildProfile(SIGN_SEEDS[key]);
}

/**
 * Calcula el signo zodiacal exacto desde una fecha YYYY-MM-DD (sin problemas de zona horaria).
 */
export function getZodiacSignFromBirthDate(birthDate: string): ZodiacProfile | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(birthDate.trim());
  if (!match) return null;

  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;

  let key: ZodiacSignKey;
  if ((month === 3 && day >= 21) || (month === 4 && day <= 19)) key = "aries";
  else if ((month === 4 && day >= 20) || (month === 5 && day <= 20)) key = "tauro";
  else if ((month === 5 && day >= 21) || (month === 6 && day <= 20)) key = "geminis";
  else if ((month === 6 && day >= 21) || (month === 7 && day <= 22)) key = "cancer";
  else if ((month === 7 && day >= 23) || (month === 8 && day <= 22)) key = "leo";
  else if ((month === 8 && day >= 23) || (month === 9 && day <= 22)) key = "virgo";
  else if ((month === 9 && day >= 23) || (month === 10 && day <= 22)) key = "libra";
  else if ((month === 10 && day >= 23) || (month === 11 && day <= 21)) key = "escorpio";
  else if ((month === 11 && day >= 22) || (month === 12 && day <= 21)) key = "sagitario";
  else if ((month === 12 && day >= 22) || (month === 1 && day <= 19)) key = "capricornio";
  else if ((month === 1 && day >= 20) || (month === 2 && day <= 18)) key = "acuario";
  else key = "piscis";

  return buildProfile(SIGN_SEEDS[key]);
}

/**
 * Número personal (numerología básica 1..9) calculado de la fecha de nacimiento.
 */
export function getLifePathNumber(birthDate: string): number {
  const digits = birthDate.replace(/[^0-9]/g, "");
  if (!digits) return 7;
  let sum = digits.split("").reduce((acc, d) => acc + Number(d), 0);
  while (sum > 9) {
    sum = String(sum)
      .split("")
      .reduce((acc, d) => acc + Number(d), 0);
  }
  return sum || 9;
}

export function formatBirthDateEs(birthDate: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(birthDate.trim());
  if (!match) return birthDate;
  const year = match[1];
  const monthIdx = Number(match[2]) - 1;
  const day = Number(match[3]);
  const monthName = MONTHS_ES[monthIdx] || match[2];
  return `${day} de ${monthName.toLowerCase()} de ${year}`;
}
