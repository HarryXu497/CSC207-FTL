type ScoreProps = {
  score: number;
};

function scoreColor(score: number): string {
  if (score <= 20) {
    return 'text-score-poor';
  }
  if (score <= 40) {
    return 'text-score-weak';
  }
  if (score <= 60) {
    return 'text-score-ok';
  }
  if (score <= 80) {
    return 'text-score-good';
  }
  return 'text-score-great';
}

export default function Score({ score }: ScoreProps) {
  return <p className={`score ${scoreColor((score + 1) * 50)}`}>{Math.round((score + 1) * 50)}</p>;
}
