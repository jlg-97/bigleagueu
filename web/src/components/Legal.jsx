import { SITE_NAME, KOFI_URL } from '../config.js';

const UPDATED = 'December 29, 2026';
const CONTACT = 'contact@bigleagueu.com';
const Mail = () => <a href={`mailto:${CONTACT}`}>{CONTACT}</a>;

export function Terms() {
  return (
    <article className="about legal">
      <h1>Terms of Use</h1>
      <p className="muted">Last updated {UPDATED}</p>
      <p>
        These terms apply to {SITE_NAME} at bigleagueu.com ("{SITE_NAME}", "we", "us"). By using the site you agree to
        them. If you don't agree, please don't use the site.
      </p>

      <h2>What the site is</h2>
      <p>
        {SITE_NAME} is a free site for exploring the NFL stats of college football alumni. It's for information and
        entertainment only. It isn't official league or school data, and it isn't meant for betting, fantasy, financial or
        other decisions where an error could cost you.
      </p>

      <h2>Accuracy</h2>
      <p>
        We work hard to get the numbers right, and we explain how on the <a href="#/about">About page</a>, but stats come
        from outside sources and our own calculations, can lag official sources, and may contain errors. The site is
        provided "as is", without warranties of any kind, including accuracy, availability or fitness for a particular
        purpose. If you spot a mistake, tell us at <Mail />.
      </p>

      <h2>Using the site and its content</h2>
      <ul>
        <li>You're welcome to use the site, share links and post screenshots, as long as you don't suggest that
          {' '}{SITE_NAME} endorses you or that the NFL, a team or a school endorses {SITE_NAME}.</li>
        <li>Please don't scrape or download the site in bulk, overload it with automated requests, try to get around its
          security, or use it for anything unlawful.</li>
        <li>The site's design, text, logo and code belong to {SITE_NAME}. The {SITE_NAME} name and logo may not be used
          as your own branding.</li>
        <li>Some data comes from openly licensed sources and stays under those licenses: nflverse data under{' '}
          <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, and our pre-1999 and missing-game data,
          adapted from Wikipedia, under <a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a> (available
          in our <a href="https://github.com/jlg-97/bigleagueu/tree/main/transform/seeds">public data files</a>). Nothing
          in these terms limits the rights those licenses give you. School conference and color data is provided by{' '}
          <a href="https://collegefootballdata.com">CollegeFootballData.com</a> under its own terms.</li>
      </ul>

      <h2>Names and trademarks</h2>
      <p>
        {SITE_NAME} is not affiliated with or endorsed by the NFL, its teams, the NCAA, any conference or any college.
        Team, league and school names, abbreviations and colors belong to their owners and are used only to identify them.
        We don't use their logos.
      </p>

      <h2>Links and donations</h2>
      <p>
        The site links to other sites, like the sources on the About page and <a href={KOFI_URL}>Ko-fi</a>. We don't
        control them, and their own terms and privacy policies apply. "Buy me a coffee" donations are voluntary gifts made
        through Ko-fi and don't buy any product, service or special access.
      </p>

      <h2>Limitation of liability</h2>
      <p>
        To the fullest extent the law allows, {SITE_NAME} and the people who run it aren't liable for any indirect,
        incidental, special or consequential damages, or for any loss that comes from using or not being able to use the
        site or relying on its content. Where liability can't be excluded, it's limited to $50.
      </p>

      <h2>Changes and ending access</h2>
      <p>
        We may change the site, these terms or the data at any time, and may stop offering the site. If we change these
        terms, we'll update the date above; using the site after that means you accept the new terms.
      </p>

      <h2>Law</h2>
      <p>These terms are governed by the laws of the State of California, without regard to its conflict of law rules.</p>

      <h2>Contact</h2>
      <p>Questions, corrections or takedown requests: <Mail />.</p>
    </article>
  );
}

export function Privacy() {
  return (
    <article className="about legal">
      <h1>Privacy Policy</h1>
      <p className="muted">Last updated {UPDATED}</p>
      <p>
        {SITE_NAME} doesn't have accounts, doesn't use cookies, doesn't run ads and doesn't sell or share personal
        information. This page explains the little we do collect and why.
      </p>

      <h2>Anonymous usage counts</h2>
      <p>
        To learn which parts of the site people use, the site sends a small request to our own domain when you open a
        tab (Stats, Compare, Leaderboard and so on), use a feature (like changing a filter, sorting a column or tapping
        Share), or leave a tab (how many seconds it was on screen). When you arrive from another site, it also sends that
        site's domain (for example reddit.com), never the full page address. These requests carry no cookies and no ID,
        so they can't be tied together to follow you from page to page or visit to visit. We only look at weekly totals.
      </p>

      <h2>Server logs</h2>
      <p>
        Like nearly every website, our hosting provider, Amazon Web Services (CloudFront), logs each request to the site:
        your IP address, browser and device type, the time, the address requested and the referring page. We use these
        logs to keep the site running and secure and to count visits (for example, visits per day, where an IP address
        and browser are combined into a one-way code that can't be reversed and isn't stored). Raw logs are deleted
        automatically after 30 days. AWS also shows us aggregate reports, such as visits by country or U.S. state and
        device type.
      </p>

      <h2>Email</h2>
      <p>
        If you email us, we receive your email address, your message and anything you include. Mail to our addresses is
        forwarded by ImprovMX to an inbox hosted by Google (Gmail), and our replies are sent through Amazon Web Services.
        We use your email only to reply and keep it only as long as needed for that. Ask us to delete it anytime.
      </p>

      <h2>Outside services</h2>
      <p>
        Everything the site needs, including its fonts and its in-browser database engine (DuckDB), is served from
        bigleagueu.com. Only if our copy of DuckDB's Parquet add-on fails to load does your browser fetch it from DuckDB's
        official server (extensions.duckdb.org), which then receives your IP address and browser details like any website
        request. If you tap "Buy me a coffee", you leave our site for Ko-fi, which has its own privacy policy.
      </p>

      <h2>What we don't do</h2>
      <ul>
        <li>No accounts, sign-ups or cookies.</li>
        <li>No advertising, ad tracking, or selling or sharing of personal information.</li>
        <li>No collection of sensitive information, and the site isn't directed to children under 13.</li>
      </ul>

      <h2>Your choices and rights</h2>
      <p>
        You can browse without sending usage counts by using a content blocker. Depending on where you live (including
        California), you may have the right to ask what personal information we have about you, to correct it, or to delete
        it. Email <Mail /> and we'll respond within 30 days. We won't treat you differently for asking.
      </p>

      <h2>Changes</h2>
      <p>
        If we change how the site handles information, for example by adding ads, we'll update this page and the date
        above before the change takes effect.
      </p>

      <h2>Contact</h2>
      <p>{SITE_NAME}: <Mail /></p>
    </article>
  );
}
