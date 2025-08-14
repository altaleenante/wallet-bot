const suits = ['♠', '♥', '♦', '♣'];
const values = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];

// Funzione per ottenere un valore numerico per ogni carta
function getCardValue(value) {
  if (value === 'J') return 11;
  if (value === 'Q') return 12;
  if (value === 'K') return 13;
  if (value === 'A') return 14;
  return parseInt(value);
}

const basePercentage = 2; // base minima percentuale
const maxPercentage = 40; // massima percentuale (esclusa regina di cuori)
const maxValue = 14; // valore massimo (asso)

let cardPercentages = {};

for (const suit of suits) {
  for (const value of values) {
    const cardName = value + suit;
    let percent = basePercentage + ((getCardValue(value) - 2) / (maxValue - 2)) * (maxPercentage - basePercentage);
    percent = Math.round(percent * 10) / 10; // arrotonda a 1 decimale

    if (cardName === 'Q♥') {
      percent = 50; // bonus speciale per Regina di cuori
    }

    cardPercentages[cardName] = percent;
  }
}

console.log(cardPercentages);

// Esporta per usare nel bot
module.exports = cardPercentages;
