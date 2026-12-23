# 夜行 Yakō, corriere notturno

![Yakō](cover.jpg)

Gioco di guida 3D nel browser: una città giapponese al neon, pioggia perpetua, traffico, passanti con ombrelli e una radio synth cupa anni '80.

**Gioca: https://dantelerario.github.io/yako/**

## Comandi

| Tasto | Azione |
| --- | --- |
| `W A S D` o frecce | guida |
| `Spazio` | freno a mano |
| `Shift` | turbo |
| `C`, `B`, `V` | visuale, guarda indietro, camera da film |
| `R` | cambia stazione radio |
| `T` | pilota automatico |
| `H`, `L` | clacson, fari |
| `X`, `K` | rinuncia al carico, rimetti l'auto in carreggiata |
| `M`, `I` | zoom della mappa, nascondi il quadro |
| `P` | pausa, garage e impostazioni |

Funziona anche con un gamepad e con i comandi a sfioramento.

## Avvio in locale

Non c'è build. Serve solo un server statico, perché i moduli JavaScript non si aprono da `file://`:

```sh
npx serve .
```

## Struttura

| File | Contenuto |
| --- | --- |
| `js/main.js` | avvio, ciclo di gioco, camere, salvataggi |
| `js/layout.js` | pianta della città, collisioni, percorsi |
| `js/city.js`, `js/bag.js` | edifici, insegne, arredi, monorotaia |
| `js/textures.js` | texture disegnate su canvas |
| `js/shaders.js`, `js/ground.js`, `js/sky.js`, `js/post.js` | luce neon, asfalto bagnato, cielo e pioggia, bloom |
| `js/cars.js`, `js/player.js`, `js/traffic.js`, `js/people.js` | auto, dinamica di guida, traffico, passanti |
| `js/missions.js`, `js/hud.js`, `js/input.js`, `js/fx.js` | consegne, quadro strumenti, comandi, effetti |
| `js/music.js`, `js/sound.js` | radio ed effetti sonori con Web Audio |
| `js/config.js` | distretti, palette, qualità grafica |

Città, auto, texture, musica ed effetti sonori sono generati dal codice. Usa [Three.js](https://threejs.org) (licenza MIT) da jsDelivr e caratteri di Google Fonts.
