/*
 * Settings → Help: a short in-app guide. Two views — a topic list (help) and the topic's
 * text (help-detail), styled like Lab's scrollable log but with no actions, just prose.
 */
(function () {
    'use strict';

    var $ = UI.$;
    var el = UI.el;
    var KEY = UI.KEY;

    var TOPICS = [
        {
            title: 'Tela inicial',
            body: [
                'A Home mostra o relógio, seus aplicativos e uma prateleira inferior para entradas HDMI ou ' +
                    'Escolhas rápidas.',
                'Segure OK em um app, entrada ou escolha rápida para pegá-lo; a barra de dicas mostra então as ' +
                    'Opções do bloco. Enquanto estiver pego, ◀▶ troca com o vizinho, ▲ abre suas opções ' +
                    '(somente entradas — renomear, arte, porta HDMI, Remover), ▼ o remove da Home, e OK ou ' +
                    'Voltar o solta no novo lugar.',
                'Remover um app da Home desta forma apenas o oculta ali — ele ainda abre em Todos os apps, no ' +
                    'fim da linha de Aplicativos. Remover uma entrada ou escolha rápida apaga esse bloco para ' +
                    'sempre (entradas podem ser adicionadas de novo depois; Escolhas rápidas podem ser ' +
                    'adicionadas novamente pelo bloco +).',
                'Segure OK em um bloco dentro de Todos os apps para fixá-lo de volta na Home em vez de apenas ' +
                    'abri-lo.',
                'Configurações → Início escolhe o que a prateleira inferior mostra: Entradas, Escolhas ' +
                    'rápidas ou oculta (Home só com apps).'
            ]
        },
        {
            title: 'Escolhas rápidas',
            body: [
                'Escolhas rápidas é uma prateleira de atalhos que você mesmo escolhe — apps, entradas, ' +
                    'emissoras de rádio, playlists, modos de plano de fundo ou uma fonte específica de fotos ' +
                    'ao vivo.',
                'Adicione uma pelo bloco + no fim da prateleira de Escolhas rápidas na Home, ou em ' +
                    'Configurações → Início → Escolhas rápidas → Adicionar atalho. Ambas abrem o mesmo ' +
                    'seletor em forma de cartão: escolha um tipo e então — dependendo do tipo — uma ' +
                    'emissora, gênero, playlist, entrada ou modo de plano de fundo para finalizar.',
                'Atalhos de rádio podem apontar para uma de suas próprias URLs de stream personalizadas, ou ' +
                    'para a entrada “Sua lista · todas as streams”, que percorre cada stream personalizado ' +
                    'que você adicionou com Próxima.',
                'Atalhos de entrada reutilizam uma entrada que você já configurou, ou criam uma nova na hora ' +
                    'via “Adicionar nova entrada…” sem sair do seletor.',
                'Atalhos de plano de fundo podem definir um modo simples (Foto, Desligado) ou uma fonte Ao ' +
                    'vivo específica; o bloco deles mostra uma miniatura ao vivo assim que uma é armazenada ' +
                    'em cache e a mantém atualizada automaticamente.',
                'Dois atalhos de um toque não precisam de configuração: Protetor de tela entra direto nele ' +
                    '(Voltar retorna aonde você estava), e Samsung Home abre o Smart Hub da própria TV.',
                'Na Home, segure OK em um atalho para pegá-lo, ◀▶ para movê-lo, ▼ para removê-lo, e OK ou ' +
                    'Voltar para soltá-lo no lugar — a mesma convenção de apps e entradas.',
                'Em Configurações → Início → Escolhas rápidas, toque OK para remover um atalho (com ' +
                    'confirmação) ou segure OK para pegá-lo e use ▲▼ para reordenar, já que essa lista rola ' +
                    'verticalmente.',
                'Até 23 atalhos cabem na prateleira, rolando para a esquerda/direita como Aplicativos e ' +
                    'Entradas.'
            ]
        },
        {
            title: 'Entradas (HDMI)',
            body: [
                'Adicione uma entrada pelo bloco + na prateleira de Entradas, ou em Escolhas rápidas → ' +
                    'Entrada → Adicionar nova entrada…; de qualquer forma, escolha a porta HDMI, uma marca ' +
                    '(para combinar arte e cor) e um nome.',
                'Segure OK em um bloco de entrada na Home para pegá-lo e pressione ▲ para o menu de opções: ' +
                    'porta HDMI, Logo, Cor, Abrir (alterna a entrada da TV ou permanece dentro do launcher), ' +
                    'Renomear e Remover.',
                '“Abrir” controla o que acontece ao pressionar o bloco: alternar a entrada real da TV (para ' +
                    'o Modo Jogo ainda valer) ou permanecer no app com Voltar retornando à Home — útil para ' +
                    'coisas como uma caixa de mídia acessada pelo próprio app em vez de uma porta HDMI física.',
                'Entradas também podem ser adicionadas como atalhos de Escolhas rápidas enquanto a ' +
                    'prateleira estiver definida como Escolhas rápidas, não apenas quando estiver definida ' +
                    'como Entradas.',
                'Configurações → Início → Entradas lista todas as entradas da mesma forma, independentemente ' +
                    'de qual prateleira está ativa: toque OK em uma para o menu de Opções, ou segure OK para ' +
                    'pegá-la e use ▲▼ para reordená-la, com uma linha Adicionar entrada no topo.',
                'Segure OK em uma escolha rápida de entrada (enquanto estiver pegada na Home) e pressione ▲ ' +
                    'para o mesmo menu de Opções — o atalho é atualizado para refletir qualquer mudança que ' +
                    'você fizer.'
            ]
        },
        {
            title: 'Planos de fundo ao vivo',
            body: [
                'Configurações → Atmosfera → Plano de fundo oferece Desligado, uma única Foto, Girar por ' +
                    'suas próprias fotos ou Ao vivo.',
                'Fontes Ao vivo: Immich (um link de álbum compartilhado) ou suas próprias Fotos fixadas.',
                'Immich precisa de um link de álbum compartilhado colado a partir do app web dele.',
                'Fixe uma foto Ao vivo de que você goste — pelo protetor de tela (segure OK → Manter esta ' +
                    'foto) ou em Configurações → Atmosfera → Plano de fundo — para que esteja sempre ' +
                    'disponível mesmo offline e apareça em Girar.',
                'Uma escolha rápida pode apontar para uma fonte Ao vivo específica (o bloco dela mostra a ' +
                    'miniatura própria dessa fonte) ou para o modo genérico Fotos ao vivo (a fonte que ' +
                    'estiver ativa no momento).'
            ]
        },
        {
            title: 'Música e Rádio',
            body: [
                'Configurações → Música oferece suas próprias URLs de stream personalizadas sem precisar de ' +
                    'servidor, ou um servidor Navidrome / Subsonic para sua própria biblioteca (reprodução ' +
                    'aleatória ou uma playlist escolhida).',
                'Adicione uma URL de stream personalizada em Configurações → Música → Rádio → Sua lista → ' +
                    'Adicionar URL de stream personalizada…; ela deve ser um endereço de stream de áudio ' +
                    'direto (terminando no próprio stream, não em uma página web, um link do YouTube ou um ' +
                    'arquivo de playlist).',
                'Os controles de música da Home (anterior / tocar-pausar / próxima) e os atalhos de rádio ' +
                    'de Escolhas rápidas usam a mesma fonte de Música, então uma mudança em um aparece no ' +
                    'outro.',
                'Uma escolha rápida pode tocar um stream personalizado específico, uma playlist do ' +
                    'Navidrome ou “Sua lista · todas as streams”, que percorre cada stream personalizado ' +
                    'que você adicionou com Próxima, pulando automaticamente para o próximo espelho se um ' +
                    'falhar ao conectar.'
            ]
        },
        {
            title: 'Protetor de tela',
            body: [
                'Configurações → Protetor de tela define o atraso de inatividade, quanto tempo cada foto ' +
                    'permanece na tela e se a tela escurece até o preto depois.',
                'Enquanto ele está ativo, um toque rápido em cada tecla faz uma ação direta: ◀▶ mostra a ' +
                    'próxima foto, ▲▼ troca a faixa de música, OK pausa ou retoma a música e Voltar sai.',
                'Segurar uma tecla, em vez disso, abre um pequeno menu na tela para essa tecla: segure ▶ ' +
                    'para a Fonte da foto (alternar entre Foto, Girar ou qualquer fonte Ao vivo configurada), ' +
                    'segure ▲ para a Fonte de música (Rádio, uma playlist do Navidrome, Aleatório) e segure OK ' +
                    'para o menu completo — fonte da foto, manter esta foto (Ao vivo), girar ligado/desligado ' +
                    '(Fotos) e fonte de música juntos em um só lugar.',
                'Dentro de qualquer um desses menus, ▲▼ move entre as linhas, ▶ ou OK abre uma linha, ◀ ou ' +
                    'Voltar volta um nível (ou fecha o menu pelo nível superior), e o próprio menu se fecha ' +
                    'sozinho após alguns segundos sem interação.',
                'Se a tela escureceu até o preto ou a legenda na tela desapareceu, o primeiro toque em uma ' +
                    'tecla apenas a desperta — toque de novo para a ação usual.'
            ]
        },
        {
            title: 'Aparência e Clima',
            body: [
                'Configurações → Aparência define o estilo do relógio (12/24 horas, com ou sem a data), a ' +
                    'fonte, o tamanho dos blocos (Confortável ou Compacto) e se os nomes dos apps aparecem ' +
                    'sob os ícones.',
                'Blocos Compactos cabem mais apps na tela de uma vez e também são o que abre espaço para ' +
                    'uma segunda linha na Home quando essa opção está ligada.',
                'Configurações → Clima define seu local (detecção automática ou busca por nome) e °C / °F; ' +
                    'uma vez definido, ele aparece na Home e também pode aparecer no protetor de tela.'
            ]
        },
        {
            title: 'Sistema',
            body: [
                'Configurações → Aparência → Estatísticas do sistema mostra a carga da CPU, a pressão de ' +
                    'memória e o armazenamento usado, como uma única linha de texto simples no canto ' +
                    'superior direito da Home — desligado por padrão, já que a maioria das pessoas não quer.',
                'O Tizen não fornece a um app web a temperatura da CPU nem um valor exato de RAM (apenas ' +
                    'uma carga de 0–100% e um status de memória Normal / Aviso / Crítico), então isto se ' +
                    'limita ao que a TV realmente consegue informar, em vez de mostrar um número inventado.'
            ]
        }
    ];

    function openTopic(i) {
        var topic = TOPICS[i];
        if (!topic) return;
        $('help-detail-title').textContent = topic.title;
        var body = $('help-detail-body');
        body.innerHTML = '';
        topic.body.forEach(function (p) {
            body.appendChild(el('p', 'help-detail-p', p));
        });
        body.scrollTop = 0;
        UI.show('help-detail');
    }

    function topicEntries() {
        return TOPICS.map(function (topic, i) {
            return { label: topic.title, run: function () { openTopic(i); } };
        });
    }

    function register() {
        SettingsCore.registerList('help', topicEntries, function () {
            return [['OK / \u25b6', 'Abrir'], ['\u25c0', 'Voltar']];
        });

        UI.register('help-detail', {
            el: $('help-detail'),
            wrap: true,
            rows: function () { return [[$('help-detail-body')]]; },
            onFocus: function () { UI.refreshHints(); },
            onKey: function (k) {
                var body = $('help-detail-body');
                if (k === KEY.LEFT) { UI.back(); return true; }
                if (k === KEY.UP) {
                    body.scrollTop = Math.max(0, body.scrollTop - 56);
                    if (window.Sound) Sound.play('move');
                    return true;
                }
                if (k === KEY.DOWN) {
                    var max = Math.max(0, body.scrollHeight - body.clientHeight);
                    body.scrollTop = Math.min(max, body.scrollTop + 56);
                    if (window.Sound) Sound.play(body.scrollTop >= max ? 'edge' : 'move');
                    return true;
                }
                return false;
            },
            hints: function () { return [['\u25b2\u25bc', 'Rolar'], ['\u25c0', 'Ajuda']]; }
        });
    }

    window.SettingsHelp = { register: register };
})();
