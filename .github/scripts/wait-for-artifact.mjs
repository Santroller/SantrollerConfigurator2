// Waits for an artifact of this workflow run to be uploaded, so a job can do its setup while the job
// making the artifact is still running, rather than waiting for it with `needs`. Gives up if that job
// ends without uploading it. Node rather than gh and jq, which the self-hosted Mac doesn't have.
//
//   node wait-for-artifact.mjs <artifact name> <name of the job that uploads it>
//
// Needs GITHUB_TOKEN, with actions: read.
const [artifact, job] = process.argv.slice(2);
const { GITHUB_API_URL, GITHUB_REPOSITORY, GITHUB_RUN_ID, GITHUB_RUN_ATTEMPT, GITHUB_TOKEN } =
  process.env;
const POLL_MS = 10_000;
const TIMEOUT_MS = 60 * 60_000;

const run = `${GITHUB_API_URL}/repos/${GITHUB_REPOSITORY}/actions/runs/${GITHUB_RUN_ID}`;

async function get(url) {
  const response = await fetch(url, {
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${GITHUB_TOKEN}`,
      'X-GitHub-Api-Version': '2022-11-28',
    },
  });
  if (!response.ok) {
    throw new Error(`${url}: ${response.status} ${await response.text()}`);
  }
  return response.json();
}

const deadline = Date.now() + TIMEOUT_MS;
for (;;) {
  try {
    const { artifacts } = await get(`${run}/artifacts?name=${encodeURIComponent(artifact)}`);
    if (artifacts.some((x) => !x.expired)) {
      console.log(`${artifact} is ready`);
      break;
    }
    // A re-run keeps the jobs that passed, so this attempt's job may not be the one that uploaded it
    const { jobs } = await get(`${run}/attempts/${GITHUB_RUN_ATTEMPT}/jobs?per_page=100`);
    const maker = jobs.find((x) => x.name === job);
    if (maker?.status === 'completed') {
      // It can finish just after the check above
      const { artifacts: late } = await get(`${run}/artifacts?name=${encodeURIComponent(artifact)}`);
      if (late.some((x) => !x.expired)) {
        console.log(`${artifact} is ready`);
        break;
      }
      console.error(`${job} ended (${maker.conclusion}) without uploading ${artifact}`);
      process.exit(1);
    }
  } catch (e) {
    // The API has the odd bad moment, which is no reason to fail a release
    console.warn(e.message);
  }
  if (Date.now() > deadline) {
    console.error(`Gave up waiting for ${artifact}`);
    process.exit(1);
  }
  console.log(`Waiting for ${artifact}...`);
  await new Promise((resolve) => setTimeout(resolve, POLL_MS));
}
