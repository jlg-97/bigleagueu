import { SITE_NAME, KOFI_URL } from '../config.js';

export default function About() {
  return (
    <article className="about">
      <h1>About {SITE_NAME}</h1>
      <p>
        {SITE_NAME} tracks how every college football program's alumni perform in the NFL. Pick schools or
        conferences, filter by position and NFL team, and compare them side by side.
      </p>

      <h2>Where does the data come from?</h2>
      <p>
        NFL stats come from <a href="https://github.com/nflverse">nflverse</a>, a free, open source NFL data project.
        School conferences and colors come from <a href="https://collegefootballdata.com">CollegeFootballData.com</a>.
      </p>

      <h2>How often is it updated?</h2>
      <p>The site checks for new stats on this schedule (Pacific time):</p>
      <ul className="schedule">
        <li><strong>Every day</strong> at 1:00 AM</li>
        <li><strong>Saturday and Sunday</strong> every 30 minutes, 9:00 AM to midnight</li>
        <li><strong>Monday and Thursday</strong> every 30 minutes, 5:00 PM to midnight</li>
      </ul>
      <p>
        New stats usually appear within an hour or two after a game ends. <strong>Data as of</strong> is when
        nflverse last published new stats. <strong>Last checked</strong> is when the site last looked for them.
      </p>

      <h2>Which school does a player count for?</h2>
      <p>
        The last college he played for. Players who transferred count only for their final school, and junior college
        stops are not counted.
      </p>

      <h2>Which conference does a school count in?</h2>
      <p>
        The conference it plays in today, for every season. For example, USC counts as Big Ten even for players who
        left before USC joined the Big Ten in 2024.
      </p>

      <h2>Do the stats include the playoffs?</h2>
      <p>
        By default, yes: <strong>Full season</strong> combines the regular season and playoffs. Use the{' '}
        <strong>Games</strong> filter to see only the regular season or only the playoffs.
      </p>

      <h2>What counts as active?</h2>
      <p>A player who has recorded a stat in the current NFL season.</p>

      <h2>Why are a few players missing a school?</h2>
      <p>About 1% of players have a college name we could not match to a program yet. We add fixes regularly.</p>

      <h2>Support the site</h2>
      <p>
        {SITE_NAME} is free and ad free. If you enjoy it, you can <a href={KOFI_URL}>buy me a coffee</a>.
      </p>
    </article>
  );
}
