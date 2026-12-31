export async function duelInviteQuestions() {
  const { TOPICS } = await import('./data/topicBank');
  const pool = [...TOPICS.questions];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, 10).map(question => question.id);
}
