# Preprint Updater: Español (es-ES)
# Mismos identificadores de mensaje que en en-US/preprint-updater.ftl.

## Menús

ppu-menu-check-library = Buscar versiones publicadas de los preprints…
ppu-menu-check-selected = Buscar versión publicada de la selección
ppu-error = Error de Preprint Updater: { $message }

## Progreso

ppu-progress-title = Preprint Updater
ppu-progress-start = { $count ->
    [one] Comprobando 1 elemento…
   *[other] Comprobando { $count } elementos…
}
ppu-stage-checking = Comprobación
ppu-stage-semantic-scholar = Semantic Scholar
ppu-stage-title-search = Búsqueda por título
ppu-progress-stage = { $stage } · { $found } encontrados · { $total } por comprobar
ppu-progress-stage-cached = { $stage } · { $found } encontrados · { $total } por comprobar, { $cached } en caché

## Mensajes

ppu-alert-no-candidates = No se encontraron preprints ni artículos de revista sin DOI.
ppu-alert-none-found = { $count ->
    [one] 1 elemento comprobado: no se encontró ninguna versión publicada.
   *[other] { $count } elementos comprobados: no se encontraron versiones publicadas.
}
ppu-busy-note = { $count ->
    [one] 1 elemento no se pudo comprobar del todo (servicio ocupado); se volverá a intentar la próxima vez.
   *[other] { $count } elementos no se pudieron comprobar del todo (servicio ocupado); se volverá a intentar la próxima vez.
}
ppu-waiting-note = { $count ->
    [one] 1 artículo aceptado aún espera su publicación; se volverá a comprobar la próxima vez.
   *[other] { $count } artículos aceptados aún esperan su publicación; se volverán a comprobar la próxima vez.
}

## Acciones en la ventana de resultados

ppu-action-migrate = Crear y migrar
ppu-action-browser = Solo abrir en el navegador
ppu-action-skip = Omitir por ahora
ppu-action-dismiss = No es el mismo artículo
ppu-action-complete = Obtener el PDF publicado

## Resumen tras aplicar

ppu-summary-migrated = { $migrated ->
    [one] 1 elemento migrado
   *[other] { $migrated } elementos migrados
} ({ $pdfs ->
    [one] 1 PDF descargado automáticamente
   *[other] { $pdfs } PDF descargados automáticamente
}).
ppu-summary-merged = { $count ->
    [one] 1 de ellos ya estaba en su biblioteca y se fusionó (no se creó ningún duplicado).
   *[other] { $count } de ellos ya estaban en su biblioteca y se fusionaron (no se crearon duplicados).
}
ppu-summary-trashed = { $count ->
    [one] 1 preprint antiguo movido a la papelera.
   *[other] { $count } preprints antiguos movidos a la papelera.
}
ppu-summary-opened = { $count ->
    [one] 1 página de artículo abierta en el navegador: arrastre el PDF al nuevo elemento.
   *[other] { $count } páginas de artículos abiertas en el navegador: arrastre los PDF a los nuevos elementos.
}
ppu-summary-dismissed = { $count ->
    [one] 1 coincidencia marcada como «no es el mismo artículo» (no se volverá a sugerir).
   *[other] { $count } coincidencias marcadas como «no es el mismo artículo» (no se volverán a sugerir).
}
ppu-summary-skipped = { $count ->
    [one] 1 omitido (se volverá a sugerir la próxima vez).
   *[other] { $count } omitidos (se volverán a sugerir la próxima vez).
}
ppu-summary-failed = Fallidos:
ppu-summary-accepted = { $count ->
    [one] 1 artículo está aceptado pero aún no publicado: conserva por ahora el PDF del preprint y lleva la etiqueta «{ $tag }». Su PDF publicado se obtendrá en una comprobación posterior.
   *[other] { $count } artículos están aceptados pero aún no publicados: conservan por ahora el PDF del preprint y llevan la etiqueta «{ $tag }». Sus PDF publicados se obtendrán en una comprobación posterior.
}
ppu-summary-completed = { $count ->
    [one] 1 artículo aceptado ya está publicado: se añadió el PDF publicado y el PDF del preprint se movió a la papelera.
   *[other] { $count } artículos aceptados ya están publicados: se añadieron los PDF publicados y los PDF de los preprints se movieron a la papelera.
}
ppu-summary-nothing = No hay nada que hacer.

## Ventana de resultados

ppu-results-window =
    .title = Preprint Updater: versiones publicadas encontradas
ppu-results-summary = { $checked ->
    [one] 1 elemento comprobado.
   *[other] { $checked } elementos comprobados.
} { $found ->
    [one] Se encontró una versión publicada para 1.
   *[other] Se encontraron versiones publicadas para { $found }.
} Elija qué hacer con cada uno. Las filas marcadas como «coincidencia de título» son suposiciones: revíselas primero.
ppu-results-set-all =
    .value = Cambiar todos a:
ppu-results-col-preprint = Preprint en su biblioteca
ppu-results-col-published = Versión publicada
ppu-results-col-source = Encontrado por
ppu-results-col-action = Qué hacer
ppu-results-to-migrate =
    .value = { $count } por migrar
ppu-results-apply =
    .label = Aplicar
ppu-results-apply-count =
    .label = Aplicar (migrar { $count })
ppu-results-cancel =
    .label = Cancelar
ppu-results-journal-article = Artículo de revista
ppu-results-found-title = Título: { $title }
ppu-badge-high = enlace confirmado
ppu-badge-medium = coincidencia de título
ppu-results-col-status = Estado
ppu-results-status-working = Migrando…
ppu-results-status-done-pdf = Hecho · PDF descargado
ppu-results-status-done-browser = Hecho · obtenga el PDF en el navegador
ppu-results-status-done-no-pdf = Hecho · sin PDF
ppu-results-status-merged-pdf = Fusionado con el elemento existente · PDF disponible
ppu-results-status-merged-browser = Fusionado con el elemento existente · obtenga el PDF en el navegador
ppu-results-status-merged-no-pdf = Fusionado con el elemento existente · sin PDF
ppu-results-existing = Ya está en su biblioteca: se fusionará
ppu-results-accepted = Aceptado, aún no publicado: la referencia se actualiza ahora y el PDF del preprint se conserva hasta que salga el PDF publicado
ppu-results-pending-ready = Esperaba su publicación: ya ha salido
ppu-results-status-accepted-pdf = Hecho · PDF del preprint conservado hasta la publicación
ppu-results-status-accepted-no-pdf = Hecho · a la espera del PDF publicado
ppu-results-status-failed = Error: { $message }
ppu-results-status-browser = Abierto en el navegador
ppu-results-status-skipped = Omitido
ppu-results-status-dismissed = No se volverá a sugerir
ppu-results-working =
    .label = Procesando…
ppu-results-close =
    .label = Cerrar

## Panel de preferencias

ppu-prefs-title = Preprint Updater
ppu-prefs-found-heading = Cuando se encuentra una versión publicada
ppu-prefs-copy-intro =
    .value = Copiar del preprint al nuevo elemento:
ppu-prefs-copy-collections =
    .label = Colecciones
ppu-prefs-copy-tags =
    .label = Etiquetas
ppu-prefs-copy-notes =
    .label = Notas
ppu-prefs-copy-related =
    .label = Elementos relacionados
ppu-prefs-old-intro =
    .value = Después, el preprint antiguo se:
ppu-prefs-old-unannotated =
    .label = Mueve a la papelera, salvo que su PDF tenga anotaciones (recomendado)
ppu-prefs-old-always =
    .label = Mueve siempre a la papelera
ppu-prefs-old-never =
    .label = Conserva siempre
ppu-prefs-pdf-heading = PDF
ppu-prefs-find-pdf =
    .label = Intentar descargar automáticamente el PDF publicado
ppu-prefs-open-browser =
    .label = Abrir el artículo en el navegador cuando el PDF deba descargarse manualmente
ppu-prefs-check-heading = Qué comprobar
ppu-prefs-check-no-doi =
    .label = Comprobar también los artículos de revista sin DOI
ppu-prefs-recheck-before =
    .value = Volver a comprobar los preprints no publicados tras
ppu-prefs-recheck-after =
    .value = días
ppu-prefs-clear-cache =
    .label = Olvidar todas las comprobaciones anteriores
ppu-prefs-cache-status =
    .value = { $count ->
        [one] 1 elemento recordado
       *[other] { $count } elementos recordados
    }
ppu-prefs-sources-heading = Fuentes
ppu-prefs-use-openalex =
    .label = OpenAlex (rápido, recomendado)
ppu-prefs-use-arxiv =
    .label = arXiv
ppu-prefs-use-biorxiv =
    .label = bioRxiv / medRxiv
ppu-prefs-use-crossref =
    .label = Crossref (enlaces preprint → artículo)
ppu-prefs-use-semantic-scholar =
    .label = Semantic Scholar (a menudo ocupado sin clave de API)
ppu-prefs-use-title-search =
    .label = Búsqueda por título en Crossref (más lenta; pregunta antes de usar una suposición)
ppu-prefs-access-heading = Opcional: acceso más rápido
ppu-prefs-access-note = Todo es opcional y está vacío por defecto. No se envía nada a menos que lo rellene.
ppu-prefs-mailto =
    .value = Correo de contacto (Crossref / OpenAlex):
ppu-prefs-openalex-key =
    .value = Clave de API de OpenAlex:
ppu-prefs-s2-key =
    .value = Clave de API de Semantic Scholar:
ppu-prefs-free-keys = Claves gratuitas:
