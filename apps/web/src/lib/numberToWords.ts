const ONES = [
  "",
  "one",
  "two",
  "three",
  "four",
  "five",
  "six",
  "seven",
  "eight",
  "nine",
  "ten",
  "eleven",
  "twelve",
  "thirteen",
  "fourteen",
  "fifteen",
  "sixteen",
  "seventeen",
  "eighteen",
  "nineteen",
];

const TENS = [
  "",
  "",
  "twenty",
  "thirty",
  "forty",
  "fifty",
  "sixty",
  "seventy",
  "eighty",
  "ninety",
];

function underOneThousand(value: number): string {
  const parts: string[] = [];
  const hundreds = Math.floor(value / 100);
  const remainder = value % 100;

  if (hundreds) parts.push(`${ONES[hundreds]} hundred`);
  if (remainder < 20) {
    if (ONES[remainder]) parts.push(ONES[remainder]);
  } else {
    const tens = Math.floor(remainder / 10);
    const ones = remainder % 10;
    parts.push(
      [TENS[tens], ONES[ones]].filter(Boolean).join("-"),
    );
  }

  return parts.join(" ");
}

export function numberToWords(value: number): string {
  if (!Number.isFinite(value)) return "";
  if (value === 0) return "zero";
  if (!Number.isInteger(value) || value < 0) return "";

  const scales = [
    { value: 1_000_000_000, name: "billion" },
    { value: 1_000_000, name: "million" },
    { value: 1_000, name: "thousand" },
  ];

  const parts: string[] = [];
  let remainder = value;
  for (const scale of scales) {
    if (remainder >= scale.value) {
      const scaleAmount = Math.floor(remainder / scale.value);
      parts.push(`${underOneThousand(scaleAmount)} ${scale.name}`);
      remainder %= scale.value;
    }
  }
  if (remainder > 0) parts.push(underOneThousand(remainder));

  return parts.join(" ");
}
