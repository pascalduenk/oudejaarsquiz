# Oudejaarsquiz

- **Meespelen:** https://pascalduenk.github.io/oudejaarsquiz/
- **Quizmaster:** https://pascalduenk.github.io/oudejaarsquiz/quizmaster.html

Een quiz voor oudejaarsavond met één telefoon per team, een show op de tv en een eigen scherm voor de quizmaster. Het thema is vuurwerk: elk team is een vuurpijl, elke categorie een vuurwerksoort en de timer een brandende lont.

| Scherm | Pagina | Voor wie |
| --- | --- | --- |
| Teamtelefoon | [index.html](https://pascalduenk.github.io/oudejaarsquiz/) | Elk team, via de QR-code |
| Quizmaster | [quizmaster.html](https://pascalduenk.github.io/oudejaarsquiz/quizmaster.html) | Jij, op de laptop en eventueel ook op je telefoon |
| Tv | `tv.html` | Openen vanuit het quizmasterscherm |

**De vragen, antwoorden, mp3's en foto's staan niet in deze repository.** Ze blijven in de browser van de quizmaster.

## Eén keer klaarzetten

1. Open [het quizmasterscherm](https://pascalduenk.github.io/oudejaarsquiz/quizmaster.html) in Chrome of Edge op de laptop en kies *Deze laptop leidt de quiz*. Kies een wachtwoord.
2. Sleep het quizpakket (of de notitie, `.md`) op het scherm.
3. Sleep alle mp3's tegelijk op het scherm. Ze worden op bestandsnaam bij het juiste nummer gezet.
4. Speel elk nummer af in de editor en klik op *Fragment begint hier* op het goede moment.
5. Voeg eventueel foto's toe. Zet het vraagnummer voor de bestandsnaam en sleep ze allemaal tegelijk op het scherm: `1.4 feest.jpg` komt bij het antwoord van vraag 1.4, `1.4 vraag.jpg` bij de vraag zelf. Je kunt een foto ook los op het vak van een vraag slepen.
6. Klik op *Quizpakket bewaren*. Dat is je reservekopie, met mp3's en foto's erin.

Gebruik op de avond zelf dezelfde browser op dezelfde laptop. Een privévenster vergeet alles zodra je het sluit.

## De quiz weer starten

1. Open [het quizmasterscherm](https://pascalduenk.github.io/oudejaarsquiz/quizmaster.html) in dezelfde browser op dezelfde laptop en log in met je wachtwoord. Je vragen, mp3's, foto's en de stand staan er nog.
2. Klik op *Tv-scherm openen*. De teams scannen de QR-code op de tv.
3. Al eens gespeeld of getest? Kies bij *Instellingen*, onder *Opnieuw beginnen*:
   - *Scores wissen, teams houden* als dezelfde teams opnieuw spelen;
   - *Alles wissen, nieuwe code* voor een nieuwe avond met nieuwe teams.
4. Klik op *Start de quiz*.

Wachtwoord vergeten? Klik onder het inlogveld op *Wachtwoord vergeten* en kies een nieuw. Andere laptop of browser? Kies *Deze laptop leidt de quiz* en open daar je bewaarde quizpakket.

## Op de avond

1. Sluit de laptop aan op de tv en kies in Windows (`Windows` + `P`) voor *Uitbreiden*.
2. Open het quizmasterscherm en klik op *Tv-scherm openen*. Sleep dat venster naar de tv en klik erop voor volledig scherm.
3. Klik op *Test het geluid*. Het geluid komt uit de laptop of de tv, afhankelijk van de gekozen uitvoer in Windows.
4. Laat elk team de QR-code scannen.
5. De grote rode knop doet steeds de volgende stap. Spatie, pijl naar rechts of een presentatieklikker werkt ook. Met `M` start en stop je de muziek.

Wil je rondlopen? Open [het quizmasterscherm](https://pascalduenk.github.io/oudejaarsquiz/quizmaster.html) op je telefoon, kies *Afstandsbediening* en log in met de quizcode en je wachtwoord. De laptop moet aan blijven.

## Goed om te weten

- Open antwoorden worden automatisch nagekeken. Bij twijfel zie je een gele rand; klik op *goed* of *fout* om te wisselen, ook na de onthulling.
- Wat een team heeft ingevuld maar niet ingestuurd, gaat vanzelf mee als de tijd om is.
- Telefoon leeg? Scan de code op een andere telefoon en kies *Ga verder als bestaand team*.
- Laptop herladen? De stand, de teams en de timer blijven bewaard.
- De stand is geheim tijdens de laatste ronde. Dat kun je uitzetten bij *Instellingen*. Daar staan ook de tijden, de joker en opnieuw beginnen.
- Bij een volgordevraag is elke goede plek 1 punt.
- Staan er in de finale teams gelijk op plek 1? Dan verschijnt de knop *Speel de beslissingsvraag*. Alleen die teams doen mee, de rest kijkt. Een schattingsvraag gaat voor, daarna komen de andere reservevragen.
- Een los vraagpakketje sleep je op het scherm *Vragen, mp3's en foto's*. Het voegt alleen die reservevraag toe; je mp3's, foto's en aanpassingen blijven staan.

## Techniek

Gewone HTML, CSS en JavaScript, zonder bouwstap of bibliotheken. Telefoons en laptop wisselen berichten uit via twee openbare MQTT-servers tegelijk (HiveMQ en EMQX), versleuteld met AES-GCM. De sleutel wordt afgeleid van de quizcode. Het quizmasterkanaal gebruikt daarnaast het wachtwoord.

```
npm start                       lokaal draaien op http://localhost:8026
npm test                        spellogica testen
node test/repetitie.mjs …       hele rondes naspelen in een tijdelijke Chrome
node test/storing.mjs …         herladen, verbroken verbinding, telefoon wisselen
node test/beslissing.mjs …      volgordevraag en gelijke stand uitspelen
node test/lek.mjs PAKKET        controleren dat er geen antwoorden in de repository staan
```
