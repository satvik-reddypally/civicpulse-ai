export default function SiteFooter() {
  return (
    <footer className="mt-24 border-t border-line">
      <div className="mx-auto grid max-w-[1640px] gap-8 px-5 py-10 text-[14px] text-muted sm:px-8 md:grid-cols-3">
        <div>
          <p className="font-display text-lg font-extrabold text-ink">CivicPulse AI</p>
          <p className="mt-2 max-w-[38ch]">
            An independent project. It is not run by or affiliated with any government body. Deadlines shown are reference targets, not legal limits.
          </p>
        </div>
        <div>
          <p className="font-semibold text-ink">Data and models</p>
          <p className="mt-2">
            Photo analysis by Google Gemini. Locations and nearby facilities from OpenStreetMap. Weather from Open-Meteo. Air quality from CPCB via data.gov.in.  Map tiles by OpenStreetMap contributors.
          </p>
        </div>
        <div>
          <p className="font-semibold text-ink">Links</p>
          <ul className="mt-2 space-y-1">
            <li><a className="underline underline-offset-2 hover:text-ink" href="https://github.com/satvik-reddypally/civicpulse-ai">Source code on GitHub</a></li>
            <li><a className="underline underline-offset-2 hover:text-ink" href="/admin">Authority console</a></li>
          </ul>
        </div>
      </div>
    </footer>
  );
}
