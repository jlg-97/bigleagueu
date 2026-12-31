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
      <ul>
        <li>
          <strong>NFL stats, games played, rosters, draft picks and Pro Bowls:</strong>{' '}
          <a href="https://github.com/nflverse">nflverse</a>, a free, open source NFL data project, under the{' '}
          <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a> license. nflverse's draft, Pro Bowl
          and snap count data is originally compiled by <a href="https://www.pro-football-reference.com">Pro Football Reference</a>.
        </li>
        <li>
          <strong>School conferences and colors:</strong>{' '}
          <a href="https://collegefootballdata.com">Data provided by CollegeFootballData.com</a>.
        </li>
        <li>
          <strong>Seasons before 1999:</strong> player pages on <a href="https://en.wikipedia.org">Wikipedia</a>, written
          by its volunteer editors, under the{' '}
          <a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a> license. Each season links to the
          exact page version it came from in our{' '}
          <a href="https://github.com/jlg-97/bigleagueu/tree/main/transform/seeds">public data files</a>, which are
          shared under the same license. <a href="https://www.wikidata.org">Wikidata</a> (CC0) helped match players
          to their pages.
        </li>
      </ul>
      <p>
        We combine these sources, match players to schools, total seasons and careers, and list older seasons under
        today's franchises, so numbers here are our own calculations from that data. None of these sources endorse
        Big League U.
      </p>

      <h2>How far back do the stats go?</h2>
      <p>
        nflverse's stats start in 1999. For players whose careers began earlier, we add their pre-1999 seasons from
        Wikipedia, back to 1983, but only after they pass three checks: their 1999+ seasons on Wikipedia match nflverse,
        their pre-1999 seasons plus 1999+ add up exactly to their official career totals, and each season lines up with
        an NFL roster spot that year. About 4 in 10 of these players pass, including most Pro Bowlers. Pre-1999
        seasons are regular season only, since official career totals don't include the playoffs and we can't check
        playoff numbers the same way.
      </p>

      <h2>Which players are included?</h2>
      <p>
        Offensive and defensive players who have played in an NFL game since 1999. For 1999 to 2012, players who never
        recorded a stat, mostly offensive linemen, are missing because nflverse has no record of their games. Kickers,
        punters and long snappers aren't included yet.
      </p>

      <h2>What does the † mean?</h2>
      <p>
        A <strong>†</strong> next to a name means that player's career started before 1999, but his earlier seasons
        didn't pass our checks, so we left them out rather than risk showing wrong numbers. His career totals count
        1999 on only, and he won't appear in pre-1999 seasons. School and conference totals on Position U include
        these partial careers, so totals that reach back before 1999 can run a bit low. Players who retired before 1999
        aren't included yet.
      </p>

      <h2>How does Position U pick a winner?</h2>
      <p>
        By default, each school gets the fantasy points of its active NFL alumni at that position for the current
        regular season (last season's, until a new one is a few weeks old). Offense uses common fantasy football
        scoring: 0.1 per rushing or receiving yard, 6 per rushing or receiving TD, 0.04 per passing yard, 4 per passing
        TD and -2 per interception. Receivers, running backs and tight ends can switch between PPR (1 per catch),
        .5 PPR and 0 PPR. Defense uses common IDP scoring: 1.5 per solo tackle, 0.75 per assisted tackle, 2 per tackle
        for loss, 4 per sack, 4 per interception, 4 per forced fumble, 1.5 per pass defended and 6 per TD. Fumbles,
        2-point conversions, fumble recoveries and safeties aren't counted. Under "More stats
        &amp; filters" you can rank by a single stat instead, count only each school's top 3 or go per player, and
        change the season.
      </p>

      <h2>Why are some stats blank for older seasons?</h2>
      <p>
        Teams didn't record tackles consistently before 1994, so tackles are blank for 1983 to 1993. Even today, tackle
        counts are unofficial and can differ between sources. Tackles for loss are blank before 1999 and from 2003 to
        2011, QB hits from 2003 to 2005 and targets from 2003 to 2008, because nflverse doesn't have them. Fantasy
        points for defensive players in those seasons leave out tackles for loss, so they run low.
      </p>

      <h2>How are games played counted?</h2>
      <p>
        From 2013 on, <strong>GP</strong> counts every game a player was on the field for, including special teams.
        nflverse doesn't have that for 1999 to 2012, so in those seasons GP counts only games where he recorded a stat,
        which can miss a few. Offensive linemen rarely record a stat, so their games before 2013 are left blank. For the
        season in progress, a player who recorded no stats can take an extra day or so to show up.
      </p>

      <h2>Are any games missing?</h2>
      <p>
        nflverse has no player stats for three games: the 1999 Ravens at Rams, and the 2000 Chargers at Chiefs and
        Bills at Dolphins. We add a player's line for those games from Wikipedia only when it makes his career add up
        to his official totals, so a few other players' 1999 or 2000 seasons may be one game short.
      </p>

      <h2>Why does an old season show today's team?</h2>
      <p>
        Seasons are listed under the franchise's current team, so the team filters work across eras. For example, the
        1988 Los Angeles Raiders count as LV, the Houston Oilers as TEN, the Baltimore Colts (through 1983) as IND, the
        St. Louis and Phoenix Cardinals as ARI, the San Diego Chargers as LAC, and the St. Louis Rams as LA. The Browns
        stay CLE and the Ravens start in 1996, as the NFL counts them. A player traded during a season shows one row for
        that season, credited to the last team he played for.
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
        Not by default. <strong>Regular season</strong> matches official career totals. Use the{' '}
        <strong>Games</strong> filter to pick <strong>Full season</strong> (regular season plus playoffs) or only the
        playoffs. Playoff stats start in 1999.
      </p>

      <h2>What counts as active?</h2>
      <p>
        A player who has been with an NFL team at any point this season, including on injured reserve or a practice
        squad. Lists for a single season show only players who got into a game.
      </p>

      <h2>Why are a few players missing a school?</h2>
      <p>About 1% of players have a college name we could not match to a program yet. We add fixes regularly.</p>

      <h2>Support the site</h2>
      <p>
        {SITE_NAME} is free and ad free. If you enjoy it, you can <a href={KOFI_URL}>buy me a coffee</a>.
      </p>
    </article>
  );
}
