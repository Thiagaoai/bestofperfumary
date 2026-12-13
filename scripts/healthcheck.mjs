try {
  const response = await fetch('http://127.0.0.1:'+(process.env.PORT ?? '4173')+'/health',{
    signal:AbortSignal.timeout(2000),
  });
  const data = response.ok ? await response.json() : null;
  if (data?.status !== 'ok') process.exitCode = 1;
} catch {
  process.exitCode = 1;
}
