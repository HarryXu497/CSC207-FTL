type ScoreProps = {
  score: number;
};

function scoreColor(score: number): string {
  if (score <= -60) {
    return 'text-score-poor';
  }
  if (score <= -20) {
    return 'text-score-weak';
  }
  if (score <= 20) {
    return 'text-score-ok';
  }
  if (score <= 60) {
    return 'text-score-good';
  }
  return 'text-score-great';
}

export default function Score({ score }: ScoreProps) {
  return <p className={`score ${scoreColor(score * 100)}`}>{Math.round(score * 100)}</p>;
}
