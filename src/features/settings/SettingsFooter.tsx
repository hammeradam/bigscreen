import { ArrowUpRight, Database } from "lucide-react";
export function SettingsFooter({ notice }: { notice: string }) {
  return (
    <>
      <div className="settings-bottom">
        <span>
          <Database size={20} /> Saved titles, viewing progress and settings
          stay on this device.
        </span>
        <span role="status">{notice}</span>
      </div>
      <section className="credits">
        <h2>
          About CineSphere <span>0.1.0 · React / Tizen</span>
        </h2>
        <p>
          This product uses the TMDB API but is not endorsed or certified by
          TMDB.
        </p>
        <a
          data-focus="tmdb-credit"
          href="https://www.themoviedb.org"
          target="_blank"
          rel="noreferrer"
          className="tmdb-link"
        >
          <img src="./tmdb.svg" alt="The Movie Database" />
          <ArrowUpRight size={18} />
        </a>
        <p className="fine-print">
          Artwork and metadata: TMDB. VidSrc is a separate third-party service;
          its availability and playback behavior are outside CineSphere’s
          control. Native playback uses your own compatible HTTPS video URL.
        </p>
      </section>
    </>
  );
}
