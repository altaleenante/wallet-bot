const { Client, GatewayIntentBits, Partials, EmbedBuilder } = require('discord.js');
const fs = require('fs');
const path = require('path');

const token = 'IL_TUO_TOKEN_BOT'; // 🔒 Inserisci qui il tuo token reale
const prefix = '!';
const adminRoleName = 'GameMaster';
const adminChannelName = 'admin-verifiche';

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.GuildMessageReactions,
    GatewayIntentBits.DirectMessages
  ],
  partials: [Partials.Message, Partials.Channel, Partials.Reaction],
});

const dataPath = path.join(__dirname, 'data.json');
let data = fs.existsSync(dataPath)
  ? JSON.parse(fs.readFileSync(dataPath))
  : { wallets: {}, transactions: {}, currentGame: null };

const cardRewardPercentages = require('./cardRewardPercentages');

function saveData() {
  fs.writeFileSync(dataPath, JSON.stringify(data, null, 2));
}

function generateDeck() {
  const semi = ['♠', '♥', '♦', '♣'];
  const valori = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
  const mazzo = [];
  for (const seme of semi) {
    for (const valore of valori) {
      mazzo.push(`${valore}${seme}`);
    }
  }
  return mazzo.sort(() => Math.random() - 0.5);
}

function generateWeightedDeck() {
  const semi = ['♠', '♥', '♦', '♣'];
  const valori = [
    ['A', 2], ['2', 2], ['3', 2], ['4', 2],
    ['5', 3], ['6', 3], ['7', 3], ['8', 4],
    ['9', 4], ['10', 5], ['J', 6], ['Q', 6], ['K', 7]
  ];

  const weightedDeck = [];

  for (const [valore, peso] of valori) {
    for (const seme of semi) {
      const carta = `${valore}${seme}`;
      for (let i = 0; i < peso; i++) {
        weightedDeck.push(carta);
      }
    }
  }

  return weightedDeck;
}

function drawWeightedCard(deck) {
  const index = Math.floor(Math.random() * deck.length);
  const carta = deck[index];
  return carta;
}

function getObiettivoPerCarta(carta) {
  const obiettivi = {
    "Q♥": "Non farti scoprire come Regina di Cuori.",
    "Q♠": "Fatti accusare al posto della Regina di Cuori.",
    // Puoi personalizzare tutti gli altri
  };

  return obiettivi[carta] || "obiettivo personale.";
}

client.once('ready', () => {
  console.log(`✅ Bot attivo come ${client.user.tag}`);
});

client.on('messageCreate', async message => {
  if (!message.content.startsWith(prefix) || message.author.bot) return;

  const args = message.content.slice(prefix.length).trim().split(/ +/);
  const cmd = args.shift().toLowerCase();

  // --- COMANDO: !startgame ---
  if (cmd === 'startgame') {
    data.currentGame = {
      players: [],
      mazzo: generateDeck(),
      carte: {},
      obiettiviCompletati: [],
      montepremi: 0,
      accuseFatte: [],
      startMessageId: null,
    };
    saveData();

    const startMessage = await message.channel.send('🎲 Partita avviata! Reagisci con ✅ per partecipare.');
    data.currentGame.startMessageId = startMessage.id;
    saveData();
    return;
  }

  // --- COMANDO: !bet <pg> <importo> ---
  if (cmd === 'bet') {
    const [pg, importo] = args;
    if (!data.currentGame || !data.wallets[pg]) return message.reply('⚠️ Partita non avviata o wallet mancante.');
    const intImporto = parseInt(importo);
    if (isNaN(intImporto) || intImporto <= 0) return message.reply('Inserisci un importo valido.');
    if (data.wallets[pg] < intImporto) return message.reply('💸 Fondi insufficienti.');

    data.wallets[pg] -= intImporto;
    data.currentGame.montepremi += intImporto;
    data.transactions[pg].push({ type: 'Puntata', amount: -intImporto, note: 'Ingresso partita' });
    saveData();
    return message.reply(`✅ ${pg} ha puntato ${intImporto} 💰`);
  }

  // --- COMANDO: !chiuseiscrizioni ---
  if (cmd === 'chiuseiscrizioni') {
    if (!data.currentGame || data.currentGame.players.length === 0) {
      return message.reply('⚠️ Nessun giocatore registrato.');
    }

    let deck = generateWeightedDeck();

    const players = data.currentGame.players;

    // Scegli un giocatore a caso per la Q♥
    const queenIndex = Math.floor(Math.random() * players.length);
    const regina = players[queenIndex];
    const qCuori = "Q♥";
    data.currentGame.carte[regina] = qCuori;

    // Rimuovi tutte le Q♥ dal mazzo
    deck = deck.filter(carta => carta !== qCuori);

    // Assegna carte agli altri giocatori
    for (const player of players) {
      if (player === regina) continue;
      const card = drawWeightedCard(deck);
      data.currentGame.carte[player] = card;
      // Rimuovi la carta scelta per evitare duplicati
      deck = deck.filter(c => c !== card);
    }

    saveData();

    // Invia i DM con la carta e obiettivo a ogni giocatore
    for (const player of players) {
      const card = data.currentGame.carte[player];
      const obiettivo = getObiettivoPerCarta(card);
      try {
        const member = await message.guild.members.fetch(player);
        await member.send(`🎴 La tua carta è: **${card}**\n🎯 Obiettivo personale: ${obiettivo}`);
      } catch {
        message.channel.send(`<@${player}> non ho potuto mandarti un DM. Abilita i messaggi privati.`);
      }
    }

    return message.channel.send('🔒 Iscrizioni chiuse e carte distribuite.');
  }

  // --- COMANDO: !creawallet <pg> ---
  if (cmd === 'creawallet') {
    const pg = args[0];
    const importoIniziale = 1000;
    if (!pg) return message.reply('❌ Devi specificare un nome PG.');
    if (data.wallets[pg]) return message.reply('⚠️ Esiste già un wallet per questo PG.');

    data.wallets[pg] = importoIniziale;
    data.transactions[pg] = [{
      type: 'Creazione',
      amount: importoIniziale,
      note: 'Importo iniziale automatico'
    }];

    saveData();
    return message.reply(`💼 Wallet creato per **${pg}** con ${importoIniziale} 💰`);
  }

  // --- COMANDO: !deletewallet <pg> ---
  if (cmd === 'deletewallet') {
    const pg = args[0];
    if (!pg) return message.reply('❌ Devi specificare il nome del PG.');
    if (!data.wallets[pg]) return message.reply('⚠️ Nessun wallet trovato per questo PG.');

    delete data.wallets[pg];
    delete data.transactions[pg];
    saveData();

    return message.reply(`🗑️ Wallet per **${pg}** eliminato con successo.`);
  }

  // --- COMANDO: !list ---
  if (cmd === 'list') {
    const list = Object.entries(data.wallets).map(([pg, saldo]) => `${pg}: ${saldo} 💰`).join('\n');
    return message.channel.send(`📄 **Lista Wallets**:\n${list || 'Nessun wallet presente.'}`);
  }

  // --- COMANDO: !detail <pg> ---
  if (cmd === 'detail') {
    const pg = args[0];
    if (!pg) return message.reply('❌ Devi specificare il nome del PG.');
    if (!data.transactions[pg]) return message.reply('Nessuna transazione trovata.');

    const history = data.transactions[pg].map(t => `• ${t.type}: ${t.amount} – ${t.note || ''}`).join('\n');
    return message.channel.send(`📋 **Dettagli per ${pg}**:\n${history}`);
  }

  // --- COMANDO: !accuse <accusatore_pg> <accusato_pg> ---
  if (cmd === 'accuse') {
    const [accusatore, sospettato] = args;
    if (!accusatore || !sospettato) return message.reply('❌ Specifica accusatore e sospettato.');
    if (!data.currentGame) return message.reply('⚠️ Nessuna partita attiva.');
    if (data.currentGame.accuseFatte.includes(accusatore)) return message.reply('Hai già accusato.');

    data.currentGame.accuseFatte.push(accusatore);

    // Trova chi ha Q♥
    const reginaEntry = Object.entries(data.currentGame.carte).find(([pg, carta]) => carta === 'Q♥');

    if (reginaEntry && reginaEntry[0] === sospettato) {
      // Accusa corretta: assegna premio
      const ricompensa = data.currentGame.montepremi;
      data.wallets[accusatore] += ricompensa;
      data.transactions[accusatore].push({ type: 'Vincita', amount: ricompensa, note: 'Accusa corretta' });

      // Penalizza il sospettato distribuendo il montepremi agli altri
      const numGiocatori = Object.keys(data.currentGame.carte).length;
      const puntataSingola = ricompensa / numGiocatori;
      let pagatoTutto = true;

      for (const [pg] of Object.entries(data.currentGame.carte)) {
        if (pg !== sospettato) {
          if (data.wallets[sospettato] >= puntataSingola) {
            data.wallets[sospettato] -= puntataSingola;
            data.wallets[pg] += puntataSingola;
            data.transactions[sospettato].push({ type: 'Penitenza', amount: -puntataSingola, note: `A ${pg}` });
            data.transactions[pg].push({ type: 'Rimborso', amount: puntataSingola, note: `Da ${sospettato}` });
          } else {
            pagatoTutto = false;
          }
        }
      }

      saveData();

      return message.channel.send(`🎯 ${accusatore} ha accusato **correttamente** ${sospettato} come Regina di Cuori! ${pagatoTutto ? '' : '⚠️ Ma non ha potuto pagare tutti e sarà bandita.'}`);
    } else {
      return message.reply('❌ Accusa sbagliata!');
    }
  }

  // --- COMANDO: !claimobiettivo <pg> ---
  if (cmd === 'claimobiettivo') {
    const pg = args[0];
    if (!pg) return message.reply('❌ Specifica il PG.');
    if (!data.currentGame) return message.reply('⚠️ Nessuna partita attiva.');
    if (data.currentGame.obiettiviCompletati.includes(pg)) return message.reply('Già fatto.');

    const carta = data.currentGame.carte[pg];
    if (!carta) return message.reply('Nessuna carta trovata per questo PG.');

    const percentuale = cardRewardPercentages[carta] || 5;
    const premio = Math.floor(data.currentGame.montepremi * percentuale / 100);

    const adminChannel = message.guild.channels.cache.find(c => c.name === adminChannelName);
    if (!adminChannel) return message.reply(`Canale admin "${adminChannelName}" non trovato.`);

    const embed = new EmbedBuilder()
      .setTitle('🎯 Richiesta Obiettivo')
      .addFields(
        { name: 'PG', value: pg },
        { name: 'Carta', value: carta },
        { name: 'Premio', value: `${premio} (${percentuale}% del montepremi)` }
      );

    const requestMessage = await adminChannel.send({ embeds: [embed] });
    await requestMessage.react('✅');
    await requestMessage.react('❌');

    const filter = (reaction, user) =>
      ['✅', '❌'].includes(reaction.emoji.name) &&
      message.guild.members.cache.get(user.id)?.roles.cache.some(r => r.name === adminRoleName);

    const collector = requestMessage.createReactionCollector({ filter, max: 1, time: 12 * 60 * 60 * 1000 });

    collector.on('collect', r => {
      if (r.emoji.name === '✅') {
        data.wallets[pg] += premio;
        data.transactions[pg].push({ type: 'Obiettivo', amount: premio, note: 'Approvato' });
        data.currentGame.obiettiviCompletati.push(pg);
        adminChannel.send(`✅ Premio assegnato a ${pg}: ${premio} 💰`);
        saveData();
      } else {
        adminChannel.send(`❌ Obiettivo rifiutato per ${pg}`);
      }
    });

    return message.reply('📝 Richiesta inviata al team.');
  }

  // --- COMANDO: !help ---
  if (cmd === 'help') {
  console.log(`[DEBUG] Comando !help ricevuto da ${message.author.tag}`);
    return message.channel.send(`
>>> 📜 **CENTRO COMANDI**:
\`!creawallet <pg>\` – Crea un wallet per PG
\`!list\` – Elenca tutti i wallet
\`!deletewallet <pg>\` – Elimina wallet per PG
\`!detail <pg>\` – Mostra movimenti wallet
\`!startgame\` – Avvia nuova partita
\`!bet <pg> <importo>\` – Fai puntata
\`!chiuseiscrizioni\` – Chiude iscrizioni e distribuisce carte
\`!accuse <accusatore_pg> <accusato_pg>\` – Fai un’accusa
\`!claimobiettivo <pg>\` – Richiedi premio obiettivo
    `);
  }
});

// --- Gestione reazioni per iscrizione a partita ---
client.on('messageReactionAdd', async (reaction, user) => {
  // Ignora bot
  if (user.bot) return;

  // Carica dati corrente partita
  if (!data.currentGame) return;

  // Verifica che la reazione sia sul messaggio di startgame
  if (reaction.message.id !== data.currentGame.startMessageId) return;

  // Solo reazione ✅ per iscrizione
  if (reaction.emoji.name !== '✅') return;

  // Aggiungi user.id se non è già nella lista giocatori
  if (!data.currentGame.players.includes(user.id)) {
    data.currentGame.players.push(user.id);
    saveData();

    // Optional: messaggio conferma in canale
    reaction.message.channel.send(`<@${user.id}> si è iscritto alla partita!`);
  }
});

// --- Funzione: genera mazzo completo con pesi per carte speciali ---
function generateWeightedDeck() {
  const semi = ['♠', '♥', '♦', '♣'];
  const valori = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];

  let mazzo = [];

  for (const s of semi) {
    for (const v of valori) {
      const carta = `${v}${s}`;
      if (carta === 'Q♥') {
        // Q♥ con peso 3
        for (let i = 0; i < 3; i++) mazzo.push(carta);
      } else if (['K♠', 'K♣', 'K♦'].includes(carta)) {
        // K semi neri con peso 2
        for (let i = 0; i < 2; i++) mazzo.push(carta);
      } else {
        mazzo.push(carta);
      }
    }
  }

  // Mischia mazzo
  return shuffleArray(mazzo);
}

// --- Funzione: estrae carta casuale dal mazzo pesato ---
function drawWeightedCard(deck) {
  if (deck.length === 0) return null;
  const index = Math.floor(Math.random() * deck.length);
  const card = deck[index];
  deck.splice(index, 1); // rimuove carta
  return card;
}

// --- Funzione: genera mazzo base senza pesi ---
function generateDeck() {
  const semi = ['♠', '♥', '♦', '♣'];
  const valori = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];

  let mazzo = [];
  for (const s of semi) {
    for (const v of valori) {
      mazzo.push(`${v}${s}`);
    }
  }
  return shuffleArray(mazzo);
}

// --- Funzione: shuffle array ---
function shuffleArray(array) {
  for (let i = array.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [array[i], array[j]] = [array[j], array[i]];
  }
  return array;
}

// --- Funzione: ottieni obiettivo per carta ---
function getObiettivoPerCarta(carta) {
  const obiettivi = {
    'Q♥': 'Scopri chi è la Regina di Cuori',
    'K♠': 'Accusa il giocatore con il Re di Picche',
    'K♣': 'Accusa il giocatore con il Re di Fiori',
    'K♦': 'Accusa il giocatore con il Re di Quadri',
    // Altri esempi...
  };
  return obiettivi[carta] || 'Completa il tuo obiettivo segreto';
}


try {
  const loaded = fs.readFileSync('./data.json');
  Object.assign(data, JSON.parse(loaded));
} catch {
  // file inesistente, inizia con dati vuoti
}

client.login('MTQwNDkyNzI2MDY2NTk3MDcwOA.GHsm-I.P7TgfoQ5Dl-aeOXnMJyAxA3xhklWGM1Pncb0c4');

