# Preprint Updater: Deutsch (de)
# Gleiche Nachrichten-IDs wie in en-US/preprint-updater.ftl.

## Menüs

ppu-menu-check-library = Preprints auf veröffentlichte Versionen prüfen…
ppu-menu-check-selected = Auswahl auf veröffentlichte Version prüfen
ppu-error = Preprint Updater – Fehler: { $message }

## Fortschritt

ppu-progress-title = Preprint Updater
ppu-progress-start = { $count ->
    [one] 1 Eintrag wird geprüft…
   *[other] { $count } Einträge werden geprüft…
}
ppu-stage-checking = Prüfung
ppu-stage-semantic-scholar = Semantic Scholar
ppu-stage-title-search = Titelsuche
ppu-progress-stage = { $stage } · { $found } gefunden · { $total } zu prüfen
ppu-progress-stage-cached = { $stage } · { $found } gefunden · { $total } zu prüfen, { $cached } aus dem Zwischenspeicher

## Meldungen

ppu-alert-no-candidates = Keine Preprints oder Zeitschriftenartikel ohne DOI gefunden.
ppu-alert-none-found = { $count ->
    [one] 1 Eintrag geprüft: keine veröffentlichte Version gefunden.
   *[other] { $count } Einträge geprüft: keine veröffentlichten Versionen gefunden.
}
ppu-busy-note = { $count ->
    [one] 1 Eintrag konnte nicht vollständig geprüft werden (Dienst ausgelastet); er wird beim nächsten Mal erneut geprüft.
   *[other] { $count } Einträge konnten nicht vollständig geprüft werden (Dienst ausgelastet); sie werden beim nächsten Mal erneut geprüft.
}
ppu-waiting-note = { $count ->
    [one] 1 angenommener Artikel wartet noch auf die Veröffentlichung; er wird beim nächsten Mal erneut geprüft.
   *[other] { $count } angenommene Artikel warten noch auf die Veröffentlichung; sie werden beim nächsten Mal erneut geprüft.
}

## Aktionen im Ergebnisfenster

ppu-action-migrate = Anlegen und übernehmen
ppu-action-browser = Nur im Browser öffnen
ppu-action-skip = Vorerst überspringen
ppu-action-dismiss = Nicht dieselbe Arbeit
ppu-action-complete = Veröffentlichtes PDF holen

## Zusammenfassung

ppu-summary-migrated = { $migrated ->
    [one] 1 Eintrag übernommen
   *[other] { $migrated } Einträge übernommen
} ({ $pdfs ->
    [one] 1 PDF automatisch heruntergeladen
   *[other] { $pdfs } PDFs automatisch heruntergeladen
}).
ppu-summary-merged = { $count ->
    [one] 1 davon war bereits in Ihrer Bibliothek und wurde zusammengeführt (kein Duplikat angelegt).
   *[other] { $count } davon waren bereits in Ihrer Bibliothek und wurden zusammengeführt (keine Duplikate angelegt).
}
ppu-summary-trashed = { $count ->
    [one] 1 altes Preprint in den Papierkorb verschoben.
   *[other] { $count } alte Preprints in den Papierkorb verschoben.
}
ppu-summary-opened = { $count ->
    [one] 1 Artikelseite im Browser geöffnet: Ziehen Sie das PDF auf den neuen Eintrag.
   *[other] { $count } Artikelseiten im Browser geöffnet: Ziehen Sie die PDFs auf die neuen Einträge.
}
ppu-summary-dismissed = { $count ->
    [one] 1 Treffer als „nicht dieselbe Arbeit“ markiert (wird nicht mehr vorgeschlagen).
   *[other] { $count } Treffer als „nicht dieselbe Arbeit“ markiert (werden nicht mehr vorgeschlagen).
}
ppu-summary-skipped = { $count ->
    [one] 1 übersprungen (wird beim nächsten Mal wieder vorgeschlagen).
   *[other] { $count } übersprungen (werden beim nächsten Mal wieder vorgeschlagen).
}
ppu-summary-failed = Fehlgeschlagen:
ppu-summary-accepted = { $count ->
    [one] 1 Artikel ist angenommen, aber noch nicht veröffentlicht: Er behält vorerst das Preprint-PDF und hat das Tag „{ $tag }“. Das veröffentlichte PDF wird bei einer späteren Prüfung geholt.
   *[other] { $count } Artikel sind angenommen, aber noch nicht veröffentlicht: Sie behalten vorerst das Preprint-PDF und haben das Tag „{ $tag }“. Die veröffentlichten PDFs werden bei einer späteren Prüfung geholt.
}
ppu-summary-completed = { $count ->
    [one] 1 angenommener Artikel ist jetzt veröffentlicht: veröffentlichtes PDF hinzugefügt, Preprint-PDF in den Papierkorb verschoben.
   *[other] { $count } angenommene Artikel sind jetzt veröffentlicht: veröffentlichte PDFs hinzugefügt, Preprint-PDFs in den Papierkorb verschoben.
}
ppu-summary-nothing = Nichts zu tun.

## Ergebnisfenster

ppu-results-window =
    .title = Preprint Updater: veröffentlichte Versionen gefunden
ppu-results-summary = { $checked ->
    [one] 1 Eintrag geprüft.
   *[other] { $checked } Einträge geprüft.
} { $found ->
    [one] Für 1 wurde eine veröffentlichte Version gefunden.
   *[other] Für { $found } wurden veröffentlichte Versionen gefunden.
} Wählen Sie für jeden Eintrag, was geschehen soll. Zeilen mit „Titeltreffer“ sind Vermutungen: bitte zuerst prüfen.
ppu-results-set-all =
    .value = Alle setzen auf:
ppu-results-col-preprint = Preprint in Ihrer Bibliothek
ppu-results-col-published = Veröffentlichte Version
ppu-results-col-source = Gefunden über
ppu-results-col-action = Aktion
ppu-results-to-migrate =
    .value = { $count } zu übernehmen
ppu-results-apply =
    .label = Anwenden
ppu-results-apply-count =
    .label = Anwenden ({ $count } übernehmen)
ppu-results-cancel =
    .label = Abbrechen
ppu-results-journal-article = Zeitschriftenartikel
ppu-results-found-title = Titel: { $title }
ppu-badge-high = bestätigte Verknüpfung
ppu-badge-medium = Titeltreffer
ppu-results-col-status = Status
ppu-results-status-working = Wird übernommen…
ppu-results-status-done-pdf = Fertig · PDF heruntergeladen
ppu-results-status-done-browser = Fertig · PDF im Browser holen
ppu-results-status-done-no-pdf = Fertig · kein PDF
ppu-results-status-merged-pdf = Mit vorhandenem Eintrag zusammengeführt · PDF vorhanden
ppu-results-status-merged-browser = Mit vorhandenem Eintrag zusammengeführt · PDF im Browser holen
ppu-results-status-merged-no-pdf = Mit vorhandenem Eintrag zusammengeführt · kein PDF
ppu-results-existing = Bereits in Ihrer Bibliothek: wird zusammengeführt
ppu-results-accepted = Angenommen, noch nicht veröffentlicht: Die Angaben werden jetzt aktualisiert, das Preprint-PDF bleibt, bis das veröffentlichte PDF erscheint
ppu-results-pending-ready = Wartete auf die Veröffentlichung: jetzt erschienen
ppu-results-status-accepted-pdf = Fertig · Preprint-PDF bleibt bis zur Veröffentlichung
ppu-results-status-accepted-no-pdf = Fertig · wartet auf das veröffentlichte PDF
ppu-results-status-failed = Fehlgeschlagen: { $message }
ppu-results-status-browser = Im Browser geöffnet
ppu-results-status-skipped = Übersprungen
ppu-results-status-dismissed = Wird nicht mehr vorgeschlagen
ppu-results-working =
    .label = Wird ausgeführt…
ppu-results-close =
    .label = Schließen

## Einstellungen

ppu-prefs-title = Preprint Updater
ppu-prefs-found-heading = Wenn eine veröffentlichte Version gefunden wird
ppu-prefs-copy-intro =
    .value = Vom Preprint in den neuen Eintrag übernehmen:
ppu-prefs-copy-collections =
    .label = Sammlungen
ppu-prefs-copy-tags =
    .label = Tags
ppu-prefs-copy-notes =
    .label = Notizen
ppu-prefs-copy-related =
    .label = Zugehörige Einträge
ppu-prefs-old-intro =
    .value = Danach wird das alte Preprint:
ppu-prefs-old-unannotated =
    .label = In den Papierkorb verschoben, außer sein PDF hat Annotationen (empfohlen)
ppu-prefs-old-always =
    .label = Immer in den Papierkorb verschoben
ppu-prefs-old-never =
    .label = Immer behalten
ppu-prefs-pdf-heading = PDF
ppu-prefs-find-pdf =
    .label = Veröffentlichtes PDF automatisch herunterladen
ppu-prefs-open-browser =
    .label = Artikel im Browser öffnen, wenn das PDF manuell heruntergeladen werden muss
ppu-prefs-check-heading = Was geprüft wird
ppu-prefs-check-no-doi =
    .label = Auch Zeitschriftenartikel ohne DOI prüfen
ppu-prefs-recheck-before =
    .value = Unveröffentlichte Preprints erneut prüfen nach
ppu-prefs-recheck-after =
    .value = Tagen
ppu-prefs-clear-cache =
    .label = Alle bisherigen Prüfungen vergessen
ppu-prefs-cache-status =
    .value = { $count ->
        [one] 1 Eintrag gespeichert
       *[other] { $count } Einträge gespeichert
    }
ppu-prefs-sources-heading = Quellen
ppu-prefs-use-openalex =
    .label = OpenAlex (schnell, empfohlen)
ppu-prefs-use-arxiv =
    .label = arXiv
ppu-prefs-use-biorxiv =
    .label = bioRxiv / medRxiv
ppu-prefs-use-crossref =
    .label = Crossref (Verknüpfungen Preprint → Artikel)
ppu-prefs-use-semantic-scholar =
    .label = Semantic Scholar (ohne API-Schlüssel oft ausgelastet)
ppu-prefs-use-title-search =
    .label = Titelsuche bei Crossref (langsamer; fragt vor der Verwendung einer Vermutung)
ppu-prefs-access-heading = Optional: schnellerer Zugriff
ppu-prefs-access-note = Alles optional und standardmäßig leer. Es wird nichts gesendet, solange Sie nichts eintragen.
ppu-prefs-mailto =
    .value = Kontakt-E-Mail (Crossref / OpenAlex):
ppu-prefs-openalex-key =
    .value = OpenAlex-API-Schlüssel:
ppu-prefs-s2-key =
    .value = Semantic-Scholar-API-Schlüssel:
ppu-prefs-free-keys = Kostenlose Schlüssel:
