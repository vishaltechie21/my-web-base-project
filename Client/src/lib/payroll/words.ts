/**
 * Convert numbers to Indian Rupees words format (Lakhs & Crores)
 * e.g., 45678.50 -> "Forty Five Thousand Six Hundred Seventy Eight Rupees and Fifty Paise Only"
 */

const ONES = [
  '',
  'One',
  'Two',
  'Three',
  'Four',
  'Five',
  'Six',
  'Seven',
  'Eight',
  'Nine',
  'Ten',
  'Eleven',
  'Twelve',
  'Thirteen',
  'Fourteen',
  'Fifteen',
  'Sixteen',
  'Seventeen',
  'Eighteen',
  'Nineteen',
];

const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

function convertUnderThousand(num: number): string {
  let str = '';
  if (num >= 100) {
    str += ONES[Math.floor(num / 100)] + ' Hundred ';
    num %= 100;
  }
  if (num >= 20) {
    str += TENS[Math.floor(num / 10)] + (num % 10 !== 0 ? ' ' + ONES[num % 10] : '');
  } else if (num > 0) {
    str += ONES[num];
  }
  return str.trim();
}

/**
 * Converts integer rupees to Indian numbering format
 */
export function convertIntegerToIndianWords(n: number): string {
  if (n === 0) return 'Zero';

  let crore = Math.floor(n / 10000000);
  n %= 10000000;
  let lakh = Math.floor(n / 100000);
  n %= 100000;
  let thousand = Math.floor(n / 1000);
  n %= 1000;
  let remainder = n;

  let result = '';

  if (crore > 0) {
    result += convertIntegerToIndianWords(crore) + ' Crore ';
  }
  if (lakh > 0) {
    result += convertUnderThousand(lakh) + ' Lakh ';
  }
  if (thousand > 0) {
    result += convertUnderThousand(thousand) + ' Thousand ';
  }
  if (remainder > 0) {
    result += convertUnderThousand(remainder);
  }

  return result.trim();
}

/**
 * Main function: format currency to words
 */
export function amountToIndianWords(amount: number): string {
  if (amount === 0) return 'Zero Rupees Only';

  const isNegative = amount < 0;
  const absAmount = Math.abs(amount);

  const rupees = Math.floor(absAmount);
  const paise = Math.round((absAmount - rupees) * 100);

  let words = '';

  if (rupees > 0) {
    words += convertIntegerToIndianWords(rupees) + ' Rupee' + (rupees === 1 ? '' : 's');
  }

  if (paise > 0) {
    if (rupees > 0) words += ' and ';
    words += convertUnderThousand(paise) + ' Paise';
  }

  if (!words) {
    words = 'Zero Rupees';
  }

  return (isNegative ? 'Minus ' : '') + words + ' Only';
}
