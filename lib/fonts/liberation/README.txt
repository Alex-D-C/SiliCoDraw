Liberation fonts 2.1.5 (https://github.com/liberationfonts/liberation-fonts), SIL Open Font License 1.1 (see LICENSE in this folder:
Digitized data copyright (c) 2010 Google Corporation, with Reserved Font Arimo, Tinos and Cousine; Copyright (c) 2012 Red Hat, Inc., with
Reserved Font Name Liberation). AUTHORS in this folder names the designers and maintainers.
The twelve .ttf files are unchanged copies from the release archive liberation-fonts-ttf-2.1.5.tar.gz
(SHA-256 7191c669bf38899f73a2094ed00f7b800553364f90e2637010a69c0e268f25d0); LICENSE and AUTHORS come from the same archive.

SiliCoDraw uses them only in its own PDF writer (Export → PDF): text in Arial / Helvetica / sans-serif, Times / serif or Courier /
monospace is written in Liberation Sans, Serif or Mono (their letters have the widths of Arial, Times New Roman and Courier New) and the
font is embedded in the PDF cut to the letters used (a subset, its name tagged like ABCDEF+LiberationSans), so the text can be copied and
searched. The license's conditions do not apply to documents made with the fonts. The editor never shows these fonts on the canvas and
never loads them at page start: a file is read only when a PDF needs it, and it is checked first against its SHA-384, written in the editor
(PDF_EMB in figure-editor.html; the smoke tests check that the hashes match these files). A file that is missing or not the pinned one is
not used: the PDF then sets that text in the reader's Helvetica, Times or Courier, as SiliCoDraw did before, and the export says so.

SHA-384 of each file (as in PDF_EMB):
  LiberationMono-BoldItalic.ttf sha384-kYPGV5hj03VXuFpounbE3Vx34yFyJCmkkA1cPZqJFfJLIleYlgnERVTbz9z8oXZ1
  LiberationMono-Bold.ttf sha384-ukzoyZT6GYHfnVXwfiusp9+ZuwA+4NHZIV5jprSA72Nv1NU10XLOuqy/JGSJfXcR
  LiberationMono-Italic.ttf sha384-2YlLzwEbU1CRy0OVdXeU9HKr8ILuLaSWjaNOwBocTI9/0ggFdX7/RF0t+MMprdZE
  LiberationMono-Regular.ttf sha384-tDBlJtHFwLGyho3brD383pBHv9jMZIKm08dJv2YIDG87eEIDWXpuNi5IiAIHT8bt
  LiberationSans-BoldItalic.ttf sha384-DF6zoIUOpY5WAIW/HlKUvJbe9zCXfjF82l+OvOeAE96t5Uaz1/vaOhan8U711m5E
  LiberationSans-Bold.ttf sha384-ARy54mCOdQ7zs97iD0RKTHFR/m13zK68Z5MXCSUBIo2RuR2pdq3RZII4wvxfr4k8
  LiberationSans-Italic.ttf sha384-1dOf8tzRa7+UfFft9mrZ8r4KnAYI+1cxsxO0xMyuXGu9PRz6/TT2ePKCaWRjIr0y
  LiberationSans-Regular.ttf sha384-2QVUDQB7rwwA4UkQGUiaITYelOvTlteyjc2MbDFU+0QLXky9Bk+ohYsevaMFv5N/
  LiberationSerif-BoldItalic.ttf sha384-PmyNv8KBAhsBejyX8udNQrZ4HqmBi/2NJENdwp/9n0G9l3UQ6IDUAiNC+LK6w3iv
  LiberationSerif-Bold.ttf sha384-WDGld09I2j3HyQQADcbWRfwgYUjEWFcjf/wLURjLeVFRVmoOvoPWPBNZ6ozUDQ8b
  LiberationSerif-Italic.ttf sha384-citf4ODaXxJxkQFhKJowMAAFlvnENVuUg7imt6VpO9pMo0CSk0sLYXv8jVvbg+/A
  LiberationSerif-Regular.ttf sha384-ApEFdcijAQ5OGicAkiuRKyqyGxUrsWjwc4knukEqFL62+X3Jfz5wxcCIGOSOScqP
A new version: replace the files and the hashes in PDF_EMB (figure-editor.html), then run the editor tests and the export fidelity check.
