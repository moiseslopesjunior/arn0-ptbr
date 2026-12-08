# Arn0+ (fork Moisés)

Launcher minimalista para Samsung Tizen TV, em **português do Brasil** — relógio, seus apps, suas
entradas de console, fotos ao vivo e música do seu próprio servidor.

Fork do [dx616b/arn0-tv](https://github.com/dx616b/arn0-tv) (que é fork de
[NelsonEU/arn0-tv](https://github.com/NelsonEU/arn0-tv)). Na TV o nome é **Arn0 PT-BR** e o
app id único é `Arn0PtBr01.Launcher` (`package="Arn0PtBr01"`), separado do upstream para a TV
nunca confundir os pacotes nem oferecer atualização do upstream por cima da tradução.

> ⚠️ **Use por sua conta e risco.** Configurar isso como o botão Home da TV altera preferências
> não documentadas pela Samsung. Veja [docs/setup-tv.md](docs/setup-tv.md).

---

## O que mudou neste fork

Este fork foi feito **sob medida para Moisés** e difere do upstream nos seguintes pontos:

### 🌐 Interface 100% em português do Brasil

- Todas as strings visíveis da interface foram traduzidas para **pt-BR** (menus, configurações,
  tela inicial, protetor de tela, ajuda, dicas do controle remoto, etc.).
- A palavra **"Consoles"** aparece como **"Entradas"** em toda a interface — cada dispositivo é
  visto como uma entrada/comando da TV.
- A **data** é exibida em português (locale `pt-BR`), com "Português" como primeira opção no
  seletor de idioma das configurações.
- Nomes de marcas e apps (YouTube, Netflix, Immich, Subsonic, PlayStation, Xbox, etc.) foram
  preservados, pois são nomes próprios.

### 🖼️ Fotos ao vivo: só Immich

- Os providers **Bing, NASA APOD, Wikimedia, Wallhaven e Unsplash** foram **removidos**.
- O **modo Mix** foi removido.
- Ficou apenas o **Immich** (seu álbum compartilhado), além do pool de **Photos** (fotos locais).

### 🎵 Música: só Subsonic

- **SomaFM** e **Radio Record** foram **removidos**.
- Ficou **apenas o Subsonic** (seu servidor), mantendo as **streams personalizadas ("Your list")**
  e as **favoritas / playlists** vindas do Subsonic.

### 🆔 Identificador único (`Arn0PtBr01.Launcher`)

- O app usa `package="Arn0PtBr01"`, `id="Arn0PtBr01.Launcher"` e nome exibido **Arn0 PT-BR**,
  separado do upstream.
- Assim a TV trata o fork como um app próprio e nunca oferece a atualização do upstream por cima
  da tradução em pt-BR.
- Por ter um id diferente, a instalação entra como um app novo na TV (basta remapear o botão
  Home / Vetro para `Arn0PtBr01.Launcher`).

### ♻️ Limpeza

- Pacote de build menor: arquivos de fontes/providers removidos também saem do `.wgt`.

---

## Instalação na TV

O pacote gerado é o `Arn0Plus.wgt`. Formas de instalar:

### Apps2Samsung (recomendado)

1. Instale o [Apps2Samsung](https://apps2samsung.com/) no celular ou PC
   ([GitHub](https://github.com/Apps2Samsung/Apps2Samsung))
2. Coloque a TV em **Modo Desenvolvedor** e conecte na mesma rede
3. Em Apps2Samsung → **Custom WGT**, selecione o `Arn0Plus.wgt` (ele **assina** na instalação)

### Manual (atualização / offline)

1. Baixe o `.wgt` deste repositório (release / artefato de build)
2. Apps2Samsung → **Custom WGT** (assina na instalação)

Opcional: use o [Vetro](https://github.com/andrearicci93/vetro) para o botão Home abrir este
launcher. Notas completas de Home / recuperação: [docs/setup-tv.md](docs/setup-tv.md).

---

## Recursos

- **Início** — relógio, apps e uma fileira inferior para entradas HDMI (consoles) ou Quick picks;
  controle por controle remoto normal
- **Fotos ao vivo** — apenas **Immich** (álbum compartilhado) + pool local
- **Prateleira de fotos** — fixar fotos ao vivo, "usar agora", ocultar papéis de parede inclusos
- **Clima** — atual + semana (Open-Meteo); detectar automaticamente ou buscar cidade
- **Música** — **somente Subsonic / Navidrome** (navegar servidor, aleatório / playlist)
  + streams personalizadas
- **Protetor de tela** — zoom panorâmico / retrato, legendas, clima, música

## Configurar na TV

Quase tudo está em **Configurações** (engrenagem no Início):

| Área | O que configurar |
| --- | --- |
| **Atmosfera → Plano de fundo** | Off / Foto / Rodar / Ao vivo; fonte (Immich); link do álbum Immich |
| **Clima** | Local (auto / busca) e °C / °F |
| **Música** | Servidor Subsonic; tocar / próxima / volume |
| **Protetor de tela** | Atraso, intervalo de fotos, escurecer |
| **Início** | Escolher Entradas, Quick picks ou ocultar a fileira inferior |
| **Aparência** | Relógio, data, fonte, rótulos de apps |
| **Aparência → Estatísticas do sistema** | CPU, memória e armazenamento em uso (linha simples no canto superior direito, off por padrão) |

Um guia curto está em **Configurações → Ajuda → Como o Arn0+ funciona**, cobrindo Início,
Quick picks, Entradas, Fotos ao vivo, Música, Protetor de tela, Aparência e Clima.

Seed opcional de build: copie `src/js/config.local.example.js` → `src/js/config.local.js`.
A maioria dos usuários pode ignorar isso e usar as Configurações na TV.

---

## Desenvolvimento

Requer Node.js 20+.

```sh
git clone https://github.com/<seu-usuario>/arn0-tv.git
cd arn0-tv
npm run preview        # http://localhost:8080
npm run build          # gera dist/Arn0Plus.wgt (release — sem config local / devLogUrl)
npm run build:local    # sideload .wgt com config.local.js + Lab → logs no PC
npm run devlog         # recebe esses logs nesta máquina (:8099)
npm run check          # lint + testes unitários
```

Setas + Enter para navegar; Esc/Backspace = voltar; `R` `G` `Y` `B` são as teclas coloridas.

Todo push para `main` regenera um pré-release; tag `v*` publica um `.wgt` versionado.

## Agradecimentos

- [NelsonEU](https://github.com/NelsonEU) — launcher original Arn0
- [dx616b](https://github.com/dx616b) — fork base Arn0+
- [PatrickSt1991](https://github.com/PatrickSt1991) / [Apps2Samsung](https://apps2samsung.com/) — instalação e catálogo
- [Immich](https://immich.app/) — fotos ao vivo
- [Navidrome](https://www.navidrome.org/) / Subsonic — música do próprio servidor

MIT — veja [LICENSE](LICENSE). Não afiliado a Samsung, Immich, Navidrome, Apps2Samsung ou Vetro.