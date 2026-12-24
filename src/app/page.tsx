import { HaalChaal } from "@/components/HaalChaal";

export default function Page() {
  return (
    <main>
      <header className="letterhead">
        <h1>
          Haal Chaal <span lang="hi">हाल चाल</span>
        </h1>
        <p>Your parent&rsquo;s last voice note, turned into what to ask when you ring home.</p>
      </header>
      <HaalChaal />
      <footer>
        <p>
          The note goes to Sarvam to be heard and is not saved by this app. Everything here clears when
          you close the page.
        </p>
      </footer>
    </main>
  );
}
