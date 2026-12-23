# 夜行 Yakō, corse notturne

![Yakō](cover.jpg)

Corse arcade in 3D, da vedere anche dall'alto come nei giochi degli anni '90, dentro una città giapponese al neon dove non smette mai di piovere. Gira nel browser, senza installare niente.

**Gioca: https://dantelerario.github.io/yako/**

## Cosa c'è

- **Nove piste**, tutte dentro la città e tutte anche al contrario, con salti, scorciatoie, treni merci, palle giganti e getti di vapore
- **Dodici mezzi**, dal furgoncino al bus di linea: tre sono già tuoi, gli altri si comprano con quello che vinci
- **Quattro modalità**: gara singola, campionato, inseguimento (l'ultimo viene eliminato), cronometro con fantasma
- **Online fino a 8**, con un codice di quattro caratteri, e **in due sullo stesso PC** a schermo diviso
- **Cinque visuali**: dall'alto, inseguimento, larga, cofano, paraurti, più la camera da film
- **Città libera** con dieci quartieri, traffico, passanti, consegne e pilota automatico
- Radio con cinque brani synth originali

## Giocare online

Chi apre la stanza riceve un codice e un link da mandare agli altri, sceglie pista e modalità e fa partire la gara. Deve tenere aperta la scheda: se la chiude, la stanza finisce.

I browser si collegano direttamente fra loro (WebRTC). Per trovarsi usano il server pubblico gratuito di [PeerJS](https://peerjs.com). Su alcune reti aziendali o molto chiuse il collegamento può non riuscire.

## Comandi

| Tasto | Azione |
| --- | --- |
| `W A S D` o frecce | guida |
| `Spazio` | freno a mano |
| `Shift` | turbo |
| `C` | cambia visuale |
| `B`, `V` | guarda indietro, camera da film |
| `K` | rimetti l'auto in pista |
| `H`, `L`, `R` | clacson, fari, stazione radio |
| `P` | pausa |
| `T`, `X` | solo in città: pilota automatico, rinuncia al carico |
| `M`, `I` | zoom della mappa, nascondi il quadro |

In due sullo stesso PC: il primo usa `W A S D`, `Spazio` e `Shift` sinistro; il secondo le frecce, `Invio` per il turbo e `Shift` destro per il freno a mano. Funzionano anche i gamepad e, su telefono, i comandi a sfioramento.

## Avvio in locale

Non c'è build. Serve solo un server statico, perché i moduli JavaScript non si aprono da `file://`:

```sh
npx serve .
```

## Struttura

| File | Contenuto |
| --- | --- |
| `js/main.js` | avvio, stati di gioco, visuali, ciclo di simulazione e disegno, salvataggi |
| `js/menus.js`, `js/hud.js`, `js/input.js` | menu, garage e stanza online, quadro strumenti, comandi |
| `js/tracks.js`, `js/trackview.js` | tracciati, traiettoria ideale, allestimento e ostacoli delle piste |
| `js/race.js` | griglia, giri, posizioni, avversari, eliminazione |
| `js/net.js` | stanze e sincronizzazione online |
| `js/vehicles.js`, `js/cars.js`, `js/fleet.js`, `js/player.js` | numeri, modelli e dinamica di guida dei mezzi |
| `js/layout.js`, `js/city.js`, `js/bag.js`, `js/config.js` | pianta della città, edifici, insegne, quartieri, qualità grafica |
| `js/textures.js`, `js/shaders.js`, `js/ground.js`, `js/sky.js`, `js/post.js`, `js/fx.js` | texture, luce neon, asfalto bagnato, pioggia, bloom, effetti |
| `js/traffic.js`, `js/people.js`, `js/missions.js` | traffico, passanti, consegne |
| `js/music.js`, `js/sound.js` | radio ed effetti sonori con Web Audio |

Città, mezzi, texture, musica ed effetti sonori sono generati dal codice. Usa [Three.js](https://threejs.org) e [PeerJS](https://peerjs.com) (licenza MIT) da jsDelivr e caratteri di Google Fonts.
