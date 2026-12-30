# Changelog

## 0.9.2

- Runs on Nextcloud 35 (tested with 35.0.4); no other changes.

## 0.9.1

- Goes with Phos Desktop and Phos Mobile 0.9.0-rc4.
- Security: a member of a shared collection could read some private files of the owner
  through the file proxy; a file is now served only if the record that names it was written
  by that member, and it is read from the writer's own storage.
- Restore from a backup: the server keeps a data epoch; clients that are ahead of a restored
  journal are told so and merge their data back (`occ phos:restored` after a manual restore,
  detected automatically otherwise). See docs/protocol.md §8b and "Backup and restore" in the
  README.
- Share page: notice that everyone you share with sees your name and the other members.

## 0.9.0

- First release candidate; Phos Desktop, Phos Mobile and Phos Nextcloud share one version number.
- Notes grouped by study project (closed project boxes with count and newest note); new projects
  and notes inside them from the web, in the desktop's record shape.
- Planner: dates from your Nextcloud calendars with the desktop's plan (theme, passages, services,
  songs), editable; passages open in the Bible.
- Project labels shown with a folder instead of the ⌂ prefix.
- Reading view as on the desktop: the desktop's workspaces as tabs, each with several windows
  (Bible with commentary columns, lexicon, book, e-book, map), the library next to them, verse
  picker with book tiles.
- Hover over a word, footnote or cross reference everywhere text is shown: lexicon entry and
  grammar ("Verb, aorist, active, indicative, 3rd person singular").
- Action bar over marked text in every text view: copy (with reference), search, facts, read
  aloud, interlinear, sentence structure, word study, bookmark, note, highlight.
- Display toggles of the desktop in the Bible window (cross references, footnotes, verse per
  line, chapter number, headings, places, persons, notes in the margin, note and project marks).
- Sentence structure: Macula tree, clause blocks, Reed-Kellogg and a free diagram that is saved
  and synced; SVG/PNG export. Glosses from your own Bible via Strong's numbers.
- Interlinear: original first or translation first, from SBLG_th/OSHB on the server or the
  Macula data.
- Places and persons marked in the Bible text, with map and Wikidata links.
- Word study: forms with their grammar and frequency, counted in the original text.
- Word study: occurrences per book as a chart over the whole canon (Old/New Testament axis,
  scale, book and share on hover, click filters the passages).
- Words with Strong's numbers dotted-underlined as on the desktop; the number shown as <5547>.
- Hebrew: the big chapter number sits in the right margin (was mid-line behind the text).
- Swedish and Swahili user interface (also book names and the sentence-structure labels).
- Data packs on demand: the sentence analysis data (14 MB) is not in the archive; an admin
  downloads it the first time it is needed (or uploads it, or `occ phos:data install`).

## 0.4.4

- Light/dark/sepia theme, shared with desktop and mobile (`setting:Display.ThemeMode`).
- Gospel synopsis, word study per Strong's number, bookmark/notes export (Markdown, HTML, text).
- Reading view closer to the desktop app: display options (Strong's, footnotes, headings,
  words of Jesus, chapter number in the margin, text zoom), verse picker, any number of parallel
  texts, side notes, print/PDF, grouped navigation.
- Anonymous read-only share links for collections.
- Graphical query builder for the server search; saved syntax diagrams shown read-only.
- Facts pages per topic.

## 0.4.3

- Facts tool on the web (topic pages with key passages, lexicon entries, sermons, media).

## 0.4.2

- Modules visible on both sides: the web lists modules that are only installed on a desktop
  (greyed, with the device name), the desktop lists modules that are only in Nextcloud and
  offers to download them.
- Light-bulb app icon and favicon.

## 0.4.1

- Presenter view in its own window, phone remote for presentations, custom deck themes,
  deck images from outside the deck folder.
- Sharing from the web: projects, presentations, sermons, exegeses, e-books, own modules.
- Phone layout for the web UI.

## 0.4.0

- Sermons editable in the web, projects and exegeses readable (RTF rendered to HTML).
- Presentations played with reveal.js; e-books (ePub, PDF) with shared reading position.

## 0.3.7

- Parallel texts mapped into the versification of the main Bible (libsword mapping tables).
- "Continue reading" from desktop workspaces; server-side Bible and commentary search;
  sermon books, pictures and maps for the chapter on the start page.

## 0.3.4

- Library as a tree, commentary view, dictionary browsing, general books with images.

## 0.3.3, 0.3.2

- Release archive and GitHub release workflow; App Store instructions.

## 0.3.1

- Web frontend (Vue 3): Bible reading with parallel text, footnotes, cross-references,
  Strong's tooltips; bookmarks, labels, notes; study pads; reading plan "today"; conflicts;
  devices; shared collections.

## 0.3.0

- SWORD module reader in PHP (zText/zCom, RawText/RawCom, zLD/RawLD/RawLD4, Sapphire),
  18 versifications, reader API.

## 0.2.3

- Nextcloud notifications when a collection is shared with you.

## 0.2.2

- File endpoint for members of shared collections; file sets only from the owner; module
  cipher keys never shared.

## 0.2.1

- Shared collections with members (users, groups, teams), permissions read/write/admin.

## 0.2.0

- Sync server: records with journal and revisions, hybrid logical clock, server-side merge
  (LWW, field-wise, diff3 for text, sets, opaque), conflicts, tombstone GC, devices,
  conformance vectors, OCS API.
