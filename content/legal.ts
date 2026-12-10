/**
 * Legal documents shown at /legal/<doc> (texts received from Hellen on 2026-12-10, reviewed by
 * legal). Bump the version in lib/legal/versions.ts whenever a text here changes.
 * Inline links: e-mail addresses, https:// URLs and "/legal/..." paths are made clickable.
 */

export type LegalBlock = { p: string } | { list: readonly string[] };
export interface LegalSection {
  h: string;
  blocks: readonly LegalBlock[];
}
export interface LegalDoc {
  title: string;
  updated: string;
  intro?: readonly string[];
  sections: readonly LegalSection[];
}

export const LEGAL_EMAIL = "privacidad@sanandoconhellen.com";

const OWNER = [
  "Titular: Hellen Ramirez Romero",
  "Documento de identificación (Malta ID / TIN): 0542346A",
  "Domicilio: 65, Crystal Towers, Triq ir-Roza, Marsaskala, Malta",
  "Teléfono: +356 9962 4012",
  `Correo de contacto: ${LEGAL_EMAIL}`,
] as const;

const UPDATED = "10 de diciembre de 2026";

export const TERMS: LegalDoc = {
  title: "Términos y condiciones",
  updated: UPDATED,
  intro: [
    "Bienvenido a Sanando con Hellen (https://sanandoconhellen.com). Al acceder, navegar, utilizar los recursos gratuitos o adquirir cualquiera de nuestros planes o meditaciones personalizadas, aceptas quedar vinculado por los siguientes Términos y Condiciones. Lee también el /legal/salud, la /legal/garantia y la /legal/privacidad.",
  ],
  sections: [
    {
      h: "1. Titularidad del Sitio Web y legislación aplicable",
      blocks: [
        { list: OWNER },
        {
          p: "Estos Términos y Condiciones se rigen por la legislación vigente en la República de Malta y la normativa aplicable de la Unión Europea. Para cualquier controversia que pudiera derivarse del uso del Sitio Web, serán competentes los tribunales de Malta, sin perjuicio de los derechos que correspondan a los consumidores según su país de residencia habitual dentro de la Unión Europea.",
        },
      ],
    },
    {
      h: "2. Requisitos de edad",
      blocks: [
        {
          p: "Los servicios y compras en Sanando con Hellen están dirigidos exclusivamente a personas mayores de 18 años. Al registrarte o realizar una compra, declaras que tienes al menos 18 años de edad y capacidad legal para contratar.",
        },
      ],
    },
    {
      h: "3. Descripción de los servicios y planes",
      blocks: [
        { p: "El Sitio Web ofrece acceso a meditaciones guiadas, ejercicios de respiración y servicios de audio personalizados con cuencos tibetanos:" },
        {
          list: [
            "Acceso gratuito: determinadas meditaciones y ejercicios de respiración están disponibles de forma gratuita y sin necesidad de registro.",
            "Suscripciones (Mensual, Anual Bienestar y Anual Premium): otorgan acceso ilimitado a la biblioteca de meditaciones y respiraciones mientras la suscripción esté activa. El Plan Anual Premium incluye además el derecho a solicitar hasta 3 meditaciones personalizadas durante el año de vigencia del plan.",
            "Meditaciones personalizadas (pago único): se pueden adquirir de forma individual (1 meditación) o en paquete (3 meditaciones a solicitar dentro del plazo de 1 año desde la compra). Una vez completado el formulario correspondiente, el audio personalizado en formato MP3 se envía al correo electrónico del usuario en un plazo máximo de 8 días naturales.",
          ],
        },
      ],
    },
    {
      h: "4. Precios, pagos y facturación",
      blocks: [
        {
          p: "Todos los precios se muestran en dólares estadounidenses (USD). El procesamiento de pagos, la conversión a la moneda local del usuario (cuando aplique) y la gestión de cobros se realizan de forma segura a través de la plataforma externa Hotmart. Al realizar una compra, aceptas también las condiciones de procesamiento de pago de Hotmart.",
        },
      ],
    },
    {
      h: "5. Propiedad intelectual y derechos de autor",
      blocks: [
        {
          p: "Todos los contenidos del Sitio Web —incluyendo meditaciones guiadas, grabaciones de voz, sonidos de cuencos tibetanos, ejercicios de respiración, textos, diseño, logotipos e imágenes— son obra original y propiedad intelectual exclusiva de Sanando con Hellen.",
        },
        { p: "Al adquirir un plan o una meditación personalizada, obtienes una licencia limitada, personal, no exclusiva e intransferible únicamente para tu uso privado. Queda estrictamente prohibido:" },
        {
          list: [
            "Grabar, descargar (fuera de los archivos MP3 enviados expresamente en las meditaciones personalizadas), copiar o reproducir el contenido.",
            "Compartir tu cuenta, contraseñas o enlaces de acceso con terceros.",
            "Distribuir, revender, alquilar o publicar total o parcialmente el material en redes sociales, plataformas de video u otros medios.",
            "Las meditaciones personalizadas son de uso estrictamente individual para la persona que las solicitó.",
          ],
        },
        {
          p: "El incumplimiento de estas normas facultará a Sanando con Hellen para suspender o cancelar de inmediato el acceso y la cuenta del usuario sin derecho a reembolso, sin perjuicio de las acciones legales que correspondan.",
        },
      ],
    },
    {
      h: "6. Tus comentarios y sugerencias",
      blocks: [
        {
          p: "Cedes a Sanando con Hellen todos los derechos sobre los comentarios, ideas o sugerencias que nos envíes sobre el Sitio Web. Si por cualquier motivo esa cesión no fuera válida, nos concedes una licencia no exclusiva, perpetua, irrevocable, gratuita y mundial para usarlos, reproducirlos, divulgarlos, sublicenciarlos, distribuirlos, modificarlos y explotarlos sin restricciones.",
        },
      ],
    },
    {
      h: "7. Enlaces a otros sitios web y redes sociales",
      blocks: [
        {
          p: "El Sitio Web puede contener enlaces a sitios o servicios de terceros, incluidas redes sociales, que no son propiedad de Sanando con Hellen ni están bajo su control. No asumimos responsabilidad por su contenido, sus políticas de privacidad ni sus prácticas, ni por los daños o pérdidas que pudieran causarse por su uso. Te recomendamos leer los términos y las políticas de privacidad de cada sitio o servicio de terceros que visites.",
        },
      ],
    },
    {
      h: "8. Usos prohibidos",
      blocks: [
        { p: "Solo puedes usar el Sitio Web con fines lícitos y de acuerdo con estos Términos. Te comprometes a no:" },
        {
          list: [
            "Usar el Sitio Web de forma que infrinja cualquier ley o normativa local, nacional o internacional.",
            "Enviar, o hacer que se envíe, spam o cualquier otra publicidad o material promocional no solicitado a través del Sitio Web.",
            "Usar robots, arañas, extractores u otros medios automáticos para acceder al Sitio Web o recopilar su contenido o datos sin nuestro permiso previo por escrito.",
            "Aplicar ingeniería inversa, descompilar, desensamblar o intentar obtener de otro modo el código fuente del Sitio Web o de cualquier software que forme parte de él, salvo en la medida en que la ley aplicable lo permita expresamente.",
            "Intentar acceder sin autorización, interferir, dañar o interrumpir cualquier parte del Sitio Web, los servidores en los que se aloja o cualquier servidor, equipo o base de datos conectado a él, o eludir cualquier medida de seguridad o de control de acceso.",
            "Sobrecargar el Sitio Web, incluso mediante un ataque de denegación de servicio.",
            "Introducir virus, troyanos, gusanos, bombas lógicas u otro material malicioso o tecnológicamente dañino.",
            "Suplantar o intentar suplantar a Sanando con Hellen, a una persona de su equipo, a otro usuario o a cualquier otra persona o entidad.",
            "Acosar, abusar, amenazar o dañar a otra persona a través del Sitio Web.",
            "Copiar, revender o sublicenciar el acceso al Sitio Web, o usarlo para crear un producto o servicio competidor, sin nuestro permiso previo por escrito.",
          ],
        },
        {
          p: "Si incumples esta sección, podremos suspender o cerrar tu acceso al Sitio Web, retirar el contenido implicado e informar del incumplimiento a las autoridades competentes.",
        },
      ],
    },
    {
      h: "9. Suspensión y cierre del acceso",
      blocks: [
        {
          p: "Podemos suspender o cerrar tu acceso de inmediato, sin previo aviso ni responsabilidad, por cualquier motivo, incluido el incumplimiento de estos Términos y Condiciones. Al cerrarse, tu derecho a usar el Sitio Web termina de inmediato.",
        },
      ],
    },
    {
      h: "10. Limitación de responsabilidad",
      blocks: [
        {
          p: "Con independencia de los daños que pudieras sufrir, la responsabilidad total de Sanando con Hellen y de sus proveedores en virtud de estos Términos, y tu único remedio, se limitará al importe que hayas pagado efectivamente a través del Sitio Web, o a 100 USD si no has comprado nada.",
        },
        {
          p: "En la máxima medida permitida por la ley aplicable, en ningún caso Sanando con Hellen ni sus proveedores serán responsables de daños especiales, incidentales, indirectos o consecuentes (incluidos, entre otros, la pérdida de beneficios, de datos o de otra información, la interrupción de la actividad, los daños personales o la pérdida de privacidad) derivados del uso o de la imposibilidad de usar el Sitio Web, de software o equipos de terceros usados con él, o en relación con cualquier disposición de estos Términos, aunque se haya advertido de la posibilidad de tales daños.",
        },
        {
          p: "Algunas jurisdicciones no permiten excluir garantías implícitas ni limitar la responsabilidad por daños incidentales o consecuentes, por lo que algunas de estas limitaciones pueden no aplicarse a ti. En ese caso, la responsabilidad de cada parte se limitará en la mayor medida que permita la ley.",
        },
      ],
    },
    {
      h: "11. El Sitio Web se ofrece «tal cual» y «según disponibilidad»",
      blocks: [
        {
          p: "El Sitio Web se ofrece «tal cual» y «según disponibilidad», con todos sus fallos y defectos y sin garantías de ningún tipo. En la máxima medida permitida por la ley aplicable, Sanando con Hellen, en su nombre y en el de sus proveedores, excluye expresamente toda garantía, expresa, implícita, legal o de otro tipo, incluidas las garantías de comerciabilidad, idoneidad para un fin concreto, titularidad y no infracción. No garantizamos que el Sitio Web cumpla tus requisitos, logre un resultado determinado, sea compatible con otros programas o sistemas, funcione sin interrupciones o sin errores, ni que los errores puedan corregirse o se corrijan.",
        },
        {
          p: "Tampoco garantizamos (i) el funcionamiento o la disponibilidad del Sitio Web o de la información, el contenido y los productos que incluye; (ii) que el Sitio Web no tenga interrupciones ni errores; (iii) la exactitud, fiabilidad o actualidad de la información o el contenido; ni (iv) que el Sitio Web, sus servidores, el contenido o los correos enviados por Sanando con Hellen estén libres de virus u otros componentes dañinos.",
        },
        {
          p: "Algunas jurisdicciones no permiten excluir ciertas garantías ni limitar determinados derechos legales de los consumidores, por lo que algunas de estas exclusiones pueden no aplicarse a ti. En ese caso, se aplicarán en la mayor medida que permita la ley.",
        },
      ],
    },
    {
      h: "12. Resolución de conflictos",
      blocks: [
        {
          p: "Si tienes una inquietud o un conflicto sobre el Sitio Web, te comprometes a intentar resolverlo primero de manera informal escribiéndonos. Si no se resuelve así, serán competentes los tribunales de Malta. Si eres consumidor, esto no te quita ningún derecho que te reconozca la ley del país donde vives para presentar una reclamación ante sus tribunales.",
        },
      ],
    },
    {
      h: "13. Personas usuarias de la Unión Europea",
      blocks: [{ p: "Si eres consumidor en la Unión Europea, te beneficias de las disposiciones obligatorias de la ley del país en el que resides." }],
    },
    {
      h: "14. Cumplimiento de la legislación de los Estados Unidos",
      blocks: [
        {
          p: "Declaras y garantizas que (i) no te encuentras en un país sujeto a embargo del Gobierno de los Estados Unidos o designado por este como país que apoya el terrorismo, y (ii) no figuras en ninguna lista de personas prohibidas o restringidas del Gobierno de los Estados Unidos.",
        },
      ],
    },
    {
      h: "15. Divisibilidad y renuncia",
      blocks: [
        {
          p: "Si alguna disposición de estos Términos se considera inaplicable o inválida, se interpretará de forma que cumpla su objetivo en la mayor medida posible según la ley aplicable, y las demás disposiciones seguirán plenamente vigentes.",
        },
        {
          p: "Salvo lo dispuesto en estos Términos, no ejercer un derecho o no exigir el cumplimiento de una obligación no afecta a la posibilidad de hacerlo más adelante, y la renuncia a reclamar un incumplimiento no supone renunciar a reclamar incumplimientos posteriores.",
        },
      ],
    },
    {
      h: "16. Cambios en estos Términos y Condiciones",
      blocks: [
        {
          p: "Podemos modificar o sustituir estos Términos en cualquier momento. Si un cambio es importante, haremos lo razonable para avisarte con al menos 30 días de antelación antes de que entre en vigor, y te pediremos aceptar la nueva versión al entrar a tu espacio. Si no estás de acuerdo con los nuevos términos, en todo o en parte, deja de usar el Sitio Web.",
        },
      ],
    },
    {
      h: "17. Contacto",
      blocks: [{ p: `Si tienes cualquier pregunta sobre estos Términos y Condiciones, escríbenos a ${LEGAL_EMAIL}.` }],
    },
  ],
};

export const HEALTH: LegalDoc = {
  title: "Aviso de salud y bienestar",
  updated: UPDATED,
  intro: [
    "Sanando con Hellen ofrece prácticas de meditación guiada, respiración consciente y sonoterapia con cuencos tibetanos diseñadas exclusivamente con fines de relajación, bienestar general, crecimiento personal y acompañamiento emocional.",
  ],
  sections: [
    {
      h: "No sustituye atención profesional",
      blocks: [
        {
          p: "El contenido y las sesiones disponibles en este Sitio Web no constituyen consejo, diagnóstico ni tratamiento médico, psicológico o psiquiátrico, ni sustituyen la atención de profesionales de la salud debidamente cualificados.",
        },
      ],
    },
    {
      h: "Condiciones médicas previas",
      blocks: [
        {
          p: "Si padeces alguna condición médica o psicológica relevante (incluyendo, entre otras, embarazo, asma o afecciones respiratorias, problemas cardíacos, epilepsia, trastornos severos de ansiedad o depresión), consulta con tu médico antes de realizar ejercicios de respiración profunda o escuchar meditaciones con frecuencias sonoras.",
        },
      ],
    },
    {
      h: "Uso seguro",
      blocks: [
        {
          p: "Nunca escuches las meditaciones ni realices los ejercicios de respiración mientras conduces, manejas maquinaria o realizas actividades que requieran tu plena atención física.",
        },
      ],
    },
    {
      h: "Situaciones de emergencia",
      blocks: [
        {
          p: "Si estás atravesando una crisis emocional severa o tienes pensamientos de autolesión, por favor detén el uso de la plataforma y contacta de inmediato con los servicios de emergencia o líneas de ayuda profesional de tu país.",
        },
      ],
    },
  ],
};

export const GUARANTEE: LegalDoc = {
  title: "Garantía, cancelación y reembolsos",
  updated: UPDATED,
  intro: ["En Sanando con Hellen queremos que tu experiencia sea transparente y tranquila. Aquí detallamos cómo funcionan nuestras garantías y cancelaciones."],
  sections: [
    {
      h: "1. Garantía de satisfacción de 7 días",
      blocks: [
        {
          p: `Todas las compras realizadas en el Sitio Web cuentan con una garantía de 7 días naturales a partir de la fecha de compra. Si sientes que el espacio o el servicio no es para ti, puedes solicitar el reembolso íntegro dentro de esos primeros 7 días escribiéndonos a ${LEGAL_EMAIL} o gestionándolo directamente desde tu cuenta en Hotmart.`,
        },
      ],
    },
    {
      h: "2. Excepción en meditaciones personalizadas entregadas",
      blocks: [
        {
          p: "Dado que las meditaciones personalizadas son productos digitales creados exclusivamente a medida según el formulario individual de cada persona, una vez que hayas recibido el archivo de audio MP3 personalizado en tu correo electrónico, no aplicará la devolución, salvo defecto técnico comprobable en el archivo entregado (en cuyo caso lo corregiremos y reenviaremos sin costo).",
        },
      ],
    },
    {
      h: "3. Renovación automática y cancelación de suscripciones",
      blocks: [
        {
          list: [
            "Los planes Mensual, Anual Bienestar y Anual Premium se renuevan automáticamente al finalizar cada período de facturación (mensual o anual) para que no pierdas el acceso a tu espacio.",
            `Puedes cancelar cuando quieras sin penalizaciones ni compromisos de permanencia. Para evitar el siguiente cobro, debes cancelar la renovación al menos 24 horas antes de la fecha de corte directamente desde tu cuenta de Hotmart (en la sección Mis compras) o escribiéndonos a ${LEGAL_EMAIL}.`,
            "Al cancelar, seguirás teniendo acceso completo al contenido hasta que finalice el período que ya habías pagado. No se realizan reembolsos parciales por días o meses no utilizados una vez iniciada una renovación.",
          ],
        },
      ],
    },
  ],
};

export const PRIVACY: LegalDoc = {
  title: "Política de privacidad",
  updated: UPDATED,
  intro: [
    "Sanando con Hellen (en adelante, también el Sitio Web) se compromete a proteger tus datos personales y a adoptar las medidas técnicas y organizativas necesarias, según el nivel de seguridad adecuado al riesgo de los datos que trata.",
  ],
  sections: [
    {
      h: "1. Responsable del tratamiento",
      blocks: [
        { p: "La responsable del tratamiento de tus datos personales es Hellen Ramirez Romero (en adelante, la Responsable del tratamiento):" },
        { list: OWNER },
      ],
    },
    {
      h: "2. Normativa aplicable",
      blocks: [
        {
          p: "Esta política se basa en el Reglamento (UE) 2016/679 del Parlamento Europeo y del Consejo, de 27 de abril de 2016 (Reglamento General de Protección de Datos, RGPD), y en la Ley de Protección de Datos de Malta (Data Protection Act, capítulo 586 de las Leyes de Malta).",
        },
      ],
    },
    {
      h: "3. Principios que aplicamos",
      blocks: [
        { p: "El tratamiento de tus datos personales sigue los principios del artículo 5 del RGPD:" },
        {
          list: [
            "Licitud, lealtad y transparencia: te informamos con claridad de para qué usamos tus datos y con qué base legal.",
            "Limitación de la finalidad: los datos se recogen con fines determinados, explícitos y legítimos.",
            "Minimización de datos: solo tratamos los datos estrictamente necesarios para esos fines.",
            "Exactitud: los datos deben ser exactos y estar actualizados.",
            "Limitación del plazo de conservación: los datos se conservan solo el tiempo necesario para sus fines.",
            "Integridad y confidencialidad: los datos se tratan de forma que se garantice su seguridad y confidencialidad.",
            "Responsabilidad proactiva: la Responsable del tratamiento se asegura de que estos principios se cumplen.",
          ],
        },
      ],
    },
    {
      h: "4. Qué datos tratamos",
      blocks: [
        {
          list: [
            "Datos de identificación y contacto: tu nombre y tu correo electrónico.",
            "Datos de tu cuenta y de acceso: el dispositivo con el que entras (un identificador aleatorio y un nombre legible del navegador y del sistema, por ejemplo «Chrome en Android»), las fechas de acceso y tus aceptaciones de estos documentos, con su versión.",
            "Datos de tus compras: los que Hotmart nos comunica cuando compras (nombre, correo, producto o plan, número de transacción y estado del pago). Nunca recibimos ni guardamos los datos de tu tarjeta.",
            "Lo que aceptas antes de pagar: las casillas que marcas antes de ir a Hotmart, con la fecha y la versión de cada texto.",
            "Datos de uso: tu progreso en las meditaciones y respiraciones, para que puedas retomar donde lo dejaste.",
            "Datos del formulario de tu meditación personalizada: lo que nos cuentas sobre ti, sobre cómo te sientes y sobre lo que quieres trabajar, y la respuesta a la pregunta sobre asma, embarazo o condiciones del corazón.",
          ],
        },
        {
          p: "Lo que compartes en el formulario de la meditación personalizada sobre tu salud y tu estado emocional son categorías especiales de datos (artículo 9 del RGPD). Solo los tratamos con tu consentimiento explícito, que das al marcar la casilla de permiso del formulario, y únicamente para crear tu meditación.",
        },
        {
          p: "El texto libre de ese formulario se revisa de forma automática para detectar lenguaje de crisis (por ejemplo, ideas de hacerse daño). Si aparece, te mostramos de inmediato recursos de ayuda y Hellen lo ve con prioridad. Esta revisión no toma ninguna decisión sobre ti: siempre la revisa una persona.",
        },
      ],
    },
    {
      h: "5. Para qué usamos tus datos y con qué base legal",
      blocks: [
        {
          list: [
            "Darte acceso a lo que compraste, mantener tu cuenta en un solo dispositivo, enviarte los enlaces de acceso y crear y entregarte tus meditaciones personalizadas: ejecución del contrato.",
            "Crear tu meditación personalizada con lo que compartes sobre tu salud y tus emociones: tu consentimiento explícito.",
            "Enviarte el regalo gratuito y, si te apuntas, nuestras novedades: tu consentimiento, que puedes retirar en cualquier momento.",
            "Proteger tu cuenta y el Sitio Web (evitar accesos indebidos, cuentas compartidas y fraude): nuestro interés legítimo en un servicio seguro.",
            "Guardar los registros de pagos y de las aceptaciones: el cumplimiento de obligaciones legales y la defensa ante posibles reclamaciones.",
          ],
        },
        { p: "No usamos tus datos para tomar decisiones automatizadas ni para elaborar perfiles con efectos sobre ti, y no los vendemos." },
      ],
    },
    {
      h: "6. Cuánto tiempo conservamos tus datos",
      blocks: [
        {
          list: [
            "Datos de tu cuenta, de acceso y de uso: mientras tu cuenta exista. Si pides borrarla, se eliminan.",
            "Respuestas del formulario de tu meditación personalizada: se borran 6 meses después de la entrega. El audio de tu meditación se queda en tu espacio.",
            "Lista del regalo y novedades: hasta que te des de baja o pidas que borremos tus datos.",
            "Registros de pagos y de aceptaciones: durante el plazo que exige la normativa fiscal y contable, o el necesario para atender posibles reclamaciones.",
          ],
        },
      ],
    },
    {
      h: "7. Con quién compartimos tus datos",
      blocks: [
        {
          p: "No cedemos ni vendemos tus datos a terceros. Para prestar el servicio trabajamos con estos proveedores, que tratan los datos solo siguiendo nuestras instrucciones (encargados del tratamiento):",
        },
        {
          list: [
            "Hotmart: gestiona los pagos y las suscripciones. Para los datos de pago actúa también como responsable, según su propia política de privacidad.",
            "Vercel: alojamiento del Sitio Web.",
            "Neon: base de datos.",
            "Resend: envío de correos electrónicos.",
            "Cloudflare: almacenamiento de los audios.",
          ],
        },
        {
          p: "Algunos de estos proveedores pueden tratar datos fuera del Espacio Económico Europeo (por ejemplo, en Estados Unidos o Brasil). En esos casos la transferencia se hace con las garantías que exige el RGPD: una decisión de adecuación de la Comisión Europea (como el Marco de Privacidad de Datos UE-EE. UU.) o las cláusulas contractuales tipo aprobadas por la Comisión.",
        },
      ],
    },
    {
      h: "8. Menores de edad",
      blocks: [{ p: "El Sitio Web y sus servicios están dirigidos exclusivamente a personas mayores de 18 años. No tratamos a sabiendas datos de menores de edad." }],
    },
    {
      h: "9. Seguridad de tus datos",
      blocks: [
        {
          p: "Adoptamos las medidas técnicas y organizativas necesarias para evitar la destrucción, pérdida o alteración accidental o ilícita de tus datos y el acceso no autorizado a ellos. Toda la comunicación con el Sitio Web va cifrada (HTTPS), los enlaces de acceso son de un solo uso y caducan en minutos, y los audios solo se sirven con enlaces temporales a quien tiene permiso.",
        },
        {
          p: "Como nadie puede garantizar que internet sea completamente inexpugnable, si ocurriera una violación de seguridad que pudiera suponer un alto riesgo para tus derechos y libertades, te lo comunicaremos sin dilación indebida.",
        },
      ],
    },
    {
      h: "10. Tus derechos",
      blocks: [
        { p: "Puedes ejercer en cualquier momento estos derechos reconocidos en el RGPD:" },
        {
          list: [
            "Acceso: saber si tratamos tus datos y obtener una copia.",
            "Rectificación: corregir datos inexactos o incompletos.",
            "Supresión («derecho al olvido»): pedir que borremos tus datos cuando ya no sean necesarios, retires tu consentimiento o te opongas al tratamiento, salvo que una ley nos obligue a conservarlos.",
            "Limitación del tratamiento: pedir que limitemos el uso de tus datos en los casos que prevé el RGPD.",
            "Portabilidad: recibir tus datos en un formato estructurado, de uso común y lectura mecánica, y que los transmitamos a otro responsable cuando sea técnicamente posible.",
            "Oposición: oponerte a que tratemos tus datos por interés legítimo.",
            "No ser objeto de decisiones basadas únicamente en el tratamiento automatizado, incluida la elaboración de perfiles.",
            "Retirar tu consentimiento en cualquier momento, sin que eso afecte a lo hecho antes de retirarlo. Retirarlo es tan fácil como darlo.",
          ],
        },
        {
          p: `Para ejercerlos, escríbenos a ${LEGAL_EMAIL} desde el correo de tu cuenta, con la referencia «RGPD-sanandoconhellen.com» y lo que pides. Solo te pediremos un documento de identidad si no podemos comprobar de otro modo que eres tú. Te responderemos en un plazo máximo de un mes.`,
        },
      ],
    },
    {
      h: "11. Cookies",
      blocks: [{ p: "El Sitio Web solo usa las cookies necesarias para funcionar. Lo explicamos en la /legal/cookies." }],
    },
    {
      h: "12. Enlaces a sitios web de terceros",
      blocks: [
        {
          p: "El Sitio Web puede incluir enlaces a páginas de terceros (por ejemplo, nuestras redes sociales o Hotmart) que no operamos. Sus titulares tienen sus propias políticas de protección de datos y son responsables de ellas.",
        },
      ],
    },
    {
      h: "13. Reclamaciones ante la autoridad de control",
      blocks: [
        {
          p: "Si consideras que no tratamos bien tus datos, puedes presentar una reclamación ante una autoridad de control, en particular la del Estado donde vives, trabajas o donde ocurrió la supuesta infracción. En Malta, la autoridad de control es la Oficina del Comisionado de Información y Protección de Datos (IDPC): https://idpc.org.mt",
        },
      ],
    },
    {
      h: "14. Cambios en esta política",
      blocks: [
        {
          p: "Podemos actualizar esta política por cambios en el servicio o en la ley. Si el cambio es importante, te lo avisaremos y te pediremos aceptar la nueva versión al entrar a tu espacio. Arriba siempre verás la fecha de la última actualización.",
        },
      ],
    },
  ],
};

export const COOKIES: LegalDoc = {
  title: "Política de cookies",
  updated: UPDATED,
  intro: [
    "Las cookies son pequeñas cantidades de información que se guardan en el navegador de cada persona para que el servidor recuerde cierta información que después solo él leerá. Facilitan la navegación y no dañan el dispositivo.",
  ],
  sections: [
    {
      h: "1. Qué cookies usamos",
      blocks: [
        {
          p: "Sanando con Hellen solo usa cookies propias y estrictamente necesarias para que el Sitio Web funcione. No usamos cookies de análisis, de publicidad ni de redes sociales, y no compartimos esta información con nadie. Por eso no te pedimos consentimiento para ellas.",
        },
        {
          list: [
            "sch_session: mantiene tu sesión abierta en tu espacio. Dura 30 días.",
            "sch_device: identifica con un número aleatorio el dispositivo vinculado a tu cuenta, para que solo se use en un dispositivo a la vez. Dura 400 días.",
            "theme: recuerda si elegiste el tema claro u oscuro. Dura 1 año.",
            "sch_gift: recuerda que ya pediste el regalo gratuito, para abrirlo en este navegador. Dura 1 año.",
            "sch_admin, sch_webauthn y admin_nav: solo para el panel de administración de Hellen; no se usan con las personas usuarias.",
          ],
        },
        {
          p: "Además, si marcas «No volver a mostrar en esta práctica» en el aviso de una respiración, o eliges ver primero las respiraciones en tu espacio, lo guardamos en el almacenamiento local de tu navegador. Esa información no sale de tu dispositivo.",
        },
      ],
    },
    {
      h: "2. Redes sociales",
      blocks: [
        {
          p: "El Sitio Web solo tiene enlaces a nuestras redes sociales (YouTube, Instagram y TikTok); no incorpora sus botones ni sus reproductores. Si sigues un enlace, cada red social aplica sus propias políticas de privacidad y de cookies.",
        },
      ],
    },
    {
      h: "3. Deshabilitar, rechazar y eliminar cookies",
      blocks: [
        {
          p: "Puedes deshabilitar, rechazar y eliminar las cookies —total o parcialmente— desde la configuración de tu navegador (por ejemplo, Chrome, Firefox, Safari o Edge). Los pasos cambian de un navegador a otro, así que consulta sus instrucciones. Si rechazas estas cookies podrás seguir viendo el Sitio Web, pero no podrás entrar a tu espacio ni se recordarán tus preferencias.",
        },
        { p: `Si tienes dudas, escríbenos a ${LEGAL_EMAIL}.` },
      ],
    },
  ],
};
