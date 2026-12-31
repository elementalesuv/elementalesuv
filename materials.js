/**
 * Malla curricular interactiva y colecciones de Elementales UV.
 * Carrera: Ingeniería Civil Industrial — Universidad de Valparaíso (11 semestres).
 *
 * Áreas formativas (5 líneas diferenciadas):
 * - matematicas : Matemáticas y Estadística
 * - ciencias    : Física y Química
 * - ingenieria  : Ingeniería y Operaciones
 * - gestion     : Gestión y Finanzas
 * - formacion   : Formación y Sello UV
 *
 * Nota de seguridad: todas las URLs deben comenzar con "https://".
 */
window.ELEMENTALES_CATALOG = {
  areas: {
    matematicas: { id: 'matematicas', label: 'Matemáticas', fullLabel: 'Matemáticas y Estadística' },
    ciencias: { id: 'ciencias', label: 'Ciencias', fullLabel: 'Física y Química' },
    ingenieria: { id: 'ingenieria', label: 'Ingeniería', fullLabel: 'Ingeniería y Operaciones' },
    gestion: { id: 'gestion', label: 'Gestión', fullLabel: 'Gestión y Finanzas' },
    formacion: { id: 'formacion', label: 'Sello UV', fullLabel: 'Formación y Sello UV' }
  },
  semesters: [
    {
      num: 1,
      roman: 'I',
      year: 1,
      title: 'Primer Semestre',
      folderUrl: 'https://drive.google.com/drive/folders/1eQDVEBCu_BX0Uqq-ub5h8G0wyJvOEnJF?usp=drive_link',
      courses: [
        {
          id: 's1-mat111',
          name: 'Fundamentos de las Matemáticas',
          code: 'MAT111',
          area: 'matematicas',
          url: 'https://drive.google.com/drive/folders/16SHlxyGYesEawV4SjtLYPe2nIv5ZcEOH?usp=drive_link',
          keywords: 'matematicas mate mates precalculo algebra basica funciones apuntes guias talleres'
        },
        {
          id: 's1-qui121',
          name: 'Química para Ingeniería',
          code: 'QUI121',
          area: 'ciencias',
          url: 'https://drive.google.com/drive/folders/1fYjP8j1r8Jh2j9yeAs-GH6XOrz9t3JVn?usp=drive_link',
          keywords: 'quimica general laboratorio estequiometria enlaces guias ppt'
        },
        {
          id: 's1-pro111',
          name: 'Fundamentos de Programación',
          code: 'PRO111',
          area: 'ingenieria',
          url: 'https://drive.google.com/drive/folders/1-pGrcVzXZ5Dc5J4Mvz3IlHApevHEpyoS?usp=drive_link',
          keywords: 'progra programacion python algoritmos codigo computacion'
        },
        {
          id: 's1-ing111',
          name: 'Desafíos de Ingeniería',
          code: 'ING111',
          area: 'ingenieria',
          url: 'https://drive.google.com/drive/folders/10jU2h0jWnxYMm4wBRTHOJxvMjguKpsX8?usp=drive_link',
          keywords: 'introduccion ingenieria proyectos desafios taller'
        },
        {
          id: 's1-cfg111',
          name: 'Desarrollo Personal',
          code: 'CFG111',
          area: 'formacion',
          url: 'https://drive.google.com/drive/folders/17ZWxZI3V9T81XHeJ2K-SeC64nOLxoxcB?usp=drive_link',
          keywords: 'formacion general habilidades blandas portafolio comunicacion'
        }
      ]
    },
    {
      num: 2,
      roman: 'II',
      year: 1,
      title: 'Segundo Semestre',
      folderUrl: 'https://drive.google.com/drive/folders/1qbgGWrg-VBxsv9TPVOs-xz74nEELdOPz?usp=drive_link',
      courses: [
        {
          id: 's2-mat121',
          name: 'Cálculo Diferencial',
          code: 'MAT121',
          area: 'matematicas',
          url: 'https://drive.google.com/drive/folders/1NyLforzFM2jqNmo5T3xoOSqPF6PxjAgI?usp=drive_link',
          keywords: 'calculo 1 derivadas limites continuidad matematicas mate'
        },
        {
          id: 's2-mat122',
          name: 'Álgebra',
          code: 'MAT122',
          area: 'matematicas',
          url: 'https://drive.google.com/drive/folders/1R7gSWfy-Nh5BYBIuAk_7MlI6LyS-JLVj?usp=drive_link',
          keywords: 'algebra 1 logica conjuntos polinomios complejos matrices matematicas'
        },
        {
          id: 's2-fis111',
          name: 'Fundamentos de Física',
          code: 'FIS111',
          area: 'ciencias',
          url: 'https://drive.google.com/drive/folders/12UurZmT2sY8J0bnJjHFvQpxQfQNpaU2-?usp=drive_link',
          keywords: 'fisica 1 vectores cinematica medicion ciencias'
        },
        {
          id: 's2-pro121',
          name: 'Programación',
          code: 'PRO121',
          area: 'ingenieria',
          url: 'https://drive.google.com/drive/folders/1iyl_t5DLGdN4cyFXfRQkWfFn6g7utluF?usp=drive_link',
          keywords: 'progra 2 python estructuras datos algoritmos software'
        },
        {
          id: 's2-ing121',
          name: 'Ingeniería, Innovación y Emprendimiento',
          code: 'ING121',
          area: 'gestion',
          url: 'https://drive.google.com/drive/folders/1yyR1BjMUx9emEBwA0yTJVqNzAJZ-t08i?usp=drive_link',
          keywords: 'innovacion emprendimiento negocios creatividad proyectos'
        }
      ]
    },
    {
      num: 3,
      roman: 'III',
      year: 2,
      title: 'Tercer Semestre',
      folderUrl: 'https://drive.google.com/drive/folders/1nnVAv0zOQJlzgPBfcBk03aeW1dRejkJF?usp=drive_link',
      courses: [
        {
          id: 's3-mat211',
          name: 'Cálculo Integral y Series',
          code: 'MAT211',
          area: 'matematicas',
          url: 'https://drive.google.com/drive/folders/1uDwAERK1R6XcFZ2falbrelr5hOmcvnw4?usp=drive_link',
          keywords: 'calculo 2 integrales series sucesiones matematicas'
        },
        {
          id: 's3-mat212',
          name: 'Álgebra Lineal',
          code: 'MAT212',
          area: 'matematicas',
          url: 'https://drive.google.com/drive/folders/1npIdu91fEZgSFW6X4QjbgqtLMJdNVbWm?usp=drive_link',
          keywords: 'algebra 2 matrices vectores espacios vectoriales valores propios'
        },
        {
          id: 's3-fis211',
          name: 'Física Mecánica',
          code: 'FIS211',
          area: 'ciencias',
          url: 'https://drive.google.com/drive/folders/1Dl848Xrol7QVVGxrqL7LPFOvffTXrFej?usp=drive_link',
          keywords: 'fisica 2 dinamica leyes newton energia rotacion mecanica'
        },
        {
          id: 's3-eii211',
          name: 'Tópicos de Formación General para Ingeniería Industrial',
          code: 'EII211',
          area: 'formacion',
          url: 'https://drive.google.com/drive/folders/1ljM2r98bAWVfeetAuu0nFo_Wls274Gxs?usp=drive_link',
          keywords: 'topicos formacion general industrial introduccion'
        },
        {
          id: 's3-eii212',
          name: 'Alfabetización Académica para Ingeniería I',
          code: 'EII212',
          area: 'formacion',
          url: 'https://drive.google.com/drive/folders/1ohORYIWOcpmaMU_S5GviULsFN3ZtTNlP?usp=drive_link',
          keywords: 'alfabetizacion academica lectura escritura informes comunicacion'
        },
        {
          id: 's3-eii213',
          name: 'TIPE Sello UV I',
          code: 'EII213',
          area: 'formacion',
          url: 'https://drive.google.com/drive/folders/1_n4xeDD5LDI_Bvh5-JNQqMipR3rqsyEF?usp=drive_link',
          keywords: 'tipe sello uv aprendizaje servicio vinculacion'
        },
        {
          id: 's3-eii214',
          name: 'Idioma I',
          code: 'EII214',
          area: 'formacion',
          url: 'https://drive.google.com/drive/folders/1g2GKHiNQUinhRPZHnzK5j2YwxymRS3ef?usp=drive_link',
          keywords: 'ingles idioma 1 lenguaje'
        }
      ]
    },
    {
      num: 4,
      roman: 'IV',
      year: 2,
      title: 'Cuarto Semestre',
      folderUrl: '',
      courses: [
        { id: 's4-calc-vv', name: 'Cálculo en Varias Variables', code: '', area: 'matematicas', url: '', keywords: 'calculo 3 multivariable derivadas parciales integrales multiples' },
        { id: 's4-edo', name: 'Ecuaciones Diferenciales Ordinarias', code: '', area: 'matematicas', url: '', keywords: 'edo ecuaciones diferenciales laplace matematicas' },
        { id: 's4-fis-calor', name: 'Física: Calor y Ondas', code: '', area: 'ciencias', url: '', keywords: 'fisica 3 calor ondas fluidos temperatura oscilaciones' },
        { id: 's4-admin', name: 'Administración de Empresas y Organizaciones', code: '', area: 'gestion', url: '', keywords: 'administracion empresas organizaciones gestion liderazgo' },
        { id: 's4-tipe2', name: 'TIPE Sello UV II', code: '', area: 'formacion', url: '', keywords: 'tipe sello uv 2 aprendizaje servicio' },
        { id: 's4-idioma2', name: 'Idioma II', code: '', area: 'formacion', url: '', keywords: 'ingles idioma 2' }
      ]
    },
    {
      num: 5,
      roman: 'V',
      year: 3,
      title: 'Quinto Semestre',
      folderUrl: '',
      courses: [
        { id: 's5-est-prob', name: 'Estadística y Probabilidades', code: '', area: 'matematicas', url: '', keywords: 'estadistica probabilidades distribuciones variables aleatorias datos' },
        { id: 's5-electro', name: 'Física: Electromagnetismo', code: '', area: 'ciencias', url: '', keywords: 'fisica 4 electromagnetismo electricidad magnetismo circuitos' },
        { id: 's5-termo', name: 'Termodinámica', code: '', area: 'ciencias', url: '', keywords: 'termodinamica energia entropia ciclos calor ingenieria' },
        { id: 's5-materiales', name: 'Análisis de Materiales y Diseño de Productos', code: '', area: 'ingenieria', url: '', keywords: 'materiales diseno productos manufactura cad' },
        { id: 's5-datascience', name: 'Principios de Data Science', code: '', area: 'ingenieria', url: '', keywords: 'ciencia de datos data science python analitica machine learning' },
        { id: 's5-contable', name: 'Análisis Financiero y Contable', code: '', area: 'gestion', url: '', keywords: 'contabilidad finanzas estados financieros balance' },
        { id: 's5-idioma3', name: 'Idioma III', code: '', area: 'formacion', url: '', keywords: 'ingles idioma 3' },
        { id: 's5-practica-basica', name: 'Práctica Básica', code: '', area: 'formacion', url: '', keywords: 'practica basica operativa industria' }
      ]
    },
    {
      num: 6,
      roman: 'VI',
      year: 3,
      title: 'Sexto Semestre',
      folderUrl: '',
      courses: [
        { id: 's6-inferencia', name: 'Inferencia Estadística', code: '', area: 'matematicas', url: '', keywords: 'estadistica 2 inferencia hipotesis regresion intervalos confianza' },
        { id: 's6-sistemico', name: 'Pensamiento Sistémico', code: '', area: 'ingenieria', url: '', keywords: 'sistemas pensamiento sistemico complejidad modelado' },
        { id: 's6-costos', name: 'Gestión Presupuestaria y Costos', code: '', area: 'gestion', url: '', keywords: 'costos presupuestos contabilidad gestion finanzas' },
        { id: 's6-economia', name: 'Microeconomía y Macroeconomía', code: '', area: 'gestion', url: '', keywords: 'economia microeconomia macroeconomia oferta demanda mercados' },
        { id: 's6-alfa2', name: 'Alfabetización Académica para Ingeniería II', code: '', area: 'formacion', url: '', keywords: 'alfabetizacion academica 2 comunicacion informes' },
        { id: 's6-idioma4', name: 'Idioma IV', code: '', area: 'formacion', url: '', keywords: 'ingles idioma 4' }
      ]
    },
    {
      num: 7,
      roman: 'VII',
      year: 4,
      title: 'Séptimo Semestre',
      folderUrl: '',
      courses: [
        { id: 's7-procesos', name: 'Procesos Industriales', code: '', area: 'ingenieria', url: '', keywords: 'procesos industriales produccion operaciones plantas' },
        { id: 's7-modelamiento', name: 'Modelamiento', code: '', area: 'ingenieria', url: '', keywords: 'modelamiento matematico optimizacion modelos' },
        { id: 's7-sistemas-info', name: 'Sistemas de Información y Administración de Datos', code: '', area: 'ingenieria', url: '', keywords: 'bases de datos sql sistemas informacion ti erp' },
        { id: 's7-talento', name: 'Gestión de Talento en las Organizaciones', code: '', area: 'gestion', url: '', keywords: 'recursos humanos personas talento organizaciones rrhh' },
        { id: 's7-circular', name: 'Economía Circular y Sostenibilidad', code: '', area: 'gestion', url: '', keywords: 'economia circular sustentabilidad sostenibilidad medioambiente' },
        { id: 's7-innovacion', name: 'Gestión de la Innovación y Emprendimiento', code: '', area: 'gestion', url: '', keywords: 'innovacion emprendimiento negocios startups' }
      ]
    },
    {
      num: 8,
      roman: 'VIII',
      year: 4,
      title: 'Octavo Semestre',
      folderUrl: '',
      courses: [
        { id: 's8-gop1', name: 'Gestión de Operaciones I', code: '', area: 'ingenieria', url: '', keywords: 'operaciones 1 produccion inventarios planificacion calidad' },
        { id: 's8-io', name: 'Investigación de Operaciones', code: '', area: 'ingenieria', url: '', keywords: 'investigacion operaciones io programacion lineal simplex optimizacion' },
        { id: 's8-bi', name: 'Visualización de Datos e Inteligencia de Negocios', code: '', area: 'ingenieria', url: '', keywords: 'power bi tableau dashboards inteligencia negocios analytics datos' },
        { id: 's8-estrategia-neg', name: 'Análisis y Estrategia de Negocios', code: '', area: 'gestion', url: '', keywords: 'estrategia negocios competitividad analisis mercado' },
        { id: 's8-ing-econ', name: 'Ingeniería Económica', code: '', area: 'gestion', url: '', keywords: 'ingenieria economica van tir flujo caja interes evaluacion' },
        { id: 's8-licenciatura', name: 'Proyecto de Licenciatura', code: '', area: 'formacion', url: '', keywords: 'licenciatura tesis proyecto integrador investigacion' }
      ]
    },
    {
      num: 9,
      roman: 'IX',
      year: 5,
      title: 'Noveno Semestre',
      folderUrl: '',
      courses: [
        { id: 's9-gop2', name: 'Gestión de Operaciones II', code: '', area: 'ingenieria', url: '', keywords: 'operaciones 2 lean manufactura servicios capacidad' },
        { id: 's9-simulacion', name: 'Simulación de Procesos y Sistemas', code: '', area: 'ingenieria', url: '', keywords: 'simulacion procesos sistemas colas eventos discretos arena' },
        { id: 's9-energia', name: 'Gestión Energética', code: '', area: 'ingenieria', url: '', keywords: 'energia eficiencia energetica renovables gestion' },
        { id: 's9-dir-estrategica', name: 'Dirección Estratégica', code: '', area: 'gestion', url: '', keywords: 'direccion estrategica gerencia estrategia organizacional' },
        { id: 's9-eval-proy', name: 'Formulación y Evaluación de Proyectos', code: '', area: 'gestion', url: '', keywords: 'evaluacion proyectos formulacion inversion van tir' },
        { id: 's9-des-org', name: 'Desarrollo Organizacional', code: '', area: 'gestion', url: '', keywords: 'desarrollo organizacional cultura cambio empresas' }
      ]
    },
    {
      num: 10,
      roman: 'X',
      year: 5,
      title: 'Décimo Semestre',
      folderUrl: '',
      courses: [
        { id: 's10-supply', name: 'Gestión de la Cadena de Suministros (Supply Chain)', code: '', area: 'ingenieria', url: '', keywords: 'logistica supply chain cadena suministros distribucion transporte' },
        { id: 's10-riesgos', name: 'Gestión de Riesgos', code: '', area: 'gestion', url: '', keywords: 'riesgos mitigacion control continuidad' },
        { id: 's10-pm', name: 'Project Management', code: '', area: 'gestion', url: '', keywords: 'gestion proyectos pmi agile scrum carta gantt' },
        { id: 's10-marketing', name: 'Estrategia de Marketing', code: '', area: 'gestion', url: '', keywords: 'marketing mercadeo clientes posicionamiento ventas' },
        { id: 's10-finanzas', name: 'Finanzas', code: '', area: 'gestion', url: '', keywords: 'finanzas corporativas inversiones riesgo capital mercados' },
        { id: 's10-comunicacion', name: 'Taller de Comunicación Efectiva', code: '', area: 'formacion', url: '', keywords: 'comunicacion efectiva presentaciones oratoria' },
        { id: 's10-electivo1', name: 'Electivo Profesional I', code: '', area: 'formacion', url: '', keywords: 'electivo profesional especialidad 1' }
      ]
    },
    {
      num: 11,
      roman: 'XI',
      year: 6,
      title: 'Undécimo Semestre',
      folderUrl: '',
      courses: [
        { id: 's11-titulo', name: 'Proyecto de Título', code: '', area: 'formacion', url: '', keywords: 'memoria tesis proyecto titulo titulacion egreso' },
        { id: 's11-practica-prof', name: 'Práctica Profesional', code: '', area: 'formacion', url: '', keywords: 'practica profesional empresa titulacion' },
        { id: 's11-electivo2', name: 'Electivo Profesional II', code: '', area: 'formacion', url: '', keywords: 'electivo profesional especialidad 2' }
      ]
    }
  ],
  collections: [
    {
      id: 'biblioteca',
      kicker: 'BIBLIOTECA DIGITAL',
      title: 'Libros y textos de apoyo',
      description: 'Textos en PDF de Cálculo, Precálculo (Stewart), Álgebra, Ecuaciones Diferenciales, Química (Chang) y Python.',
      url: 'https://drive.google.com/drive/folders/15tEOWkGEQ3sG9EFrEQc8l9F5C05qoknh?usp=drive_link',
      tags: 'biblioteca libros pdf stewart chang calculo precalculo algebra ecuaciones diferenciales python quimica'
    },
    {
      id: 'logos',
      kicker: 'RECURSOS GRÁFICOS',
      title: 'Logos Universidad de Valparaíso',
      description: 'Logotipos e imágenes institucionales de la UV listos para portadas, informes y presentaciones.',
      url: 'https://drive.google.com/drive/folders/1oLyaB5IPbbDfVfNkEaALpZrp6oFdqBsr?usp=drive_link',
      tags: 'logos universidad valparaiso imagenes png informes portadas presentaciones'
    }
  ]
};
