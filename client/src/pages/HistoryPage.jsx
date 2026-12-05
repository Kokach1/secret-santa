import { useNavigate } from 'react-router-dom';
import SiteFooter from '../components/SiteFooter';
import PixelSprite from '../components/PixelSprite';

export default function HistoryPage() {
    const navigate = useNavigate();

    return (
        <div className="min-h-screen flex flex-col justify-between px-3 sm:px-4 pt-6">
            <main className="w-full max-w-3xl mx-auto flex-1 py-4">
                <div className="x8-window w-full">
                    <div className="x8-window__bar">
                        <span className="flex items-center gap-2">
                            <PixelSprite name="santa" scale={2} />
                            <span>History_of_Santa.txt</span>
                        </span>
                        <span className="x8-window__dots" aria-hidden="true"><i /><i /><i /></span>
                    </div>

                    <div className="x8-window__body space-y-5">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                            <h1 className="x8-h2" style={{ color: 'var(--x8-red-lo)', marginBottom: 0 }}>
                                History of Santa Claus
                            </h1>
                            <button
                                type="button"
                                onClick={() => navigate(-1)}
                                className="x8-btn x8-btn--sm x8-btn--night shrink-0"
                            >
                                Back
                            </button>
                        </div>

                        <div className="flex justify-center py-2">
                            <PixelSprite name="santa" scale={4} className="x8-sprite--bob" />
                        </div>

                        <div className="space-y-4">
                            <div className="x8-px p-4 space-y-1" style={{ '--bd': 'var(--x8-ink)', background: 'var(--x8-paper)' }}>
                                <h2 className="x8-h4" style={{ color: 'var(--x8-red-lo)' }}>1. Saint Nicholas of Myra (4th Century)</h2>
                                <p>
                                    The historical inspiration behind Santa Claus is Saint Nicholas, a 4th-century Christian Greek bishop of Myra (in modern-day Turkey). He became renowned for secret gift-giving—such as tossing gold coins through a window to help three impoverished sisters, which legend says landed in stockings drying by the fire.
                                </p>
                            </div>

                            <div className="x8-px p-4 space-y-1" style={{ '--bd': 'var(--x8-ink)', background: 'var(--x8-paper)' }}>
                                <h2 className="x8-h4" style={{ color: 'var(--x8-red-lo)' }}>2. Dutch Sinterklaas to &ldquo;Santa Claus&rdquo;</h2>
                                <p>
                                    Dutch settlers carried the feast and folklore of <em>Sinterklaas</em> (derived from Saint Nicholas) to New Amsterdam (modern New York City) in the 17th century. Over time, English speakers blended the pronunciation of <em>Sinterklaas</em> into &ldquo;Santa Claus.&rdquo;
                                </p>
                            </div>

                            <div className="x8-px p-4 space-y-1" style={{ '--bd': 'var(--x8-ink)', background: 'var(--x8-paper)' }}>
                                <h2 className="x8-h4" style={{ color: 'var(--x8-red-lo)' }}>3. Clement Clarke Moore &amp; Flying Reindeer (1823)</h2>
                                <p>
                                    The 1823 poem <em>&ldquo;A Visit from St. Nicholas&rdquo;</em> (commonly known as <em>&apos;Twas the Night Before Christmas</em>), attributed to Clement Clarke Moore, popularized Santa visiting on Christmas Eve in a sleigh pulled by eight flying reindeer and entering through the chimney.
                                </p>
                            </div>

                            <div className="x8-px p-4 space-y-1" style={{ '--bd': 'var(--x8-ink)', background: 'var(--x8-paper)' }}>
                                <h2 className="x8-h4" style={{ color: 'var(--x8-red-lo)' }}>4. Thomas Nast &amp; Modern Lore (1860s–Present)</h2>
                                <p>
                                    Illustrator Thomas Nast shaped the modern visual image of Santa Claus in <em>Harper&apos;s Weekly</em>—a cheerful, white-bearded figure in a red suit with white fur trim, living at the North Pole with elves and keeping a list of children.
                                </p>
                            </div>
                        </div>

                        <div className="pt-2 flex flex-wrap items-center justify-between gap-2 text-sm">
                            <span style={{ color: 'var(--x8-ink)' }}>Source: Wikipedia</span>
                            <a
                                href="https://en.wikipedia.org/wiki/Santa_Claus"
                                target="_blank"
                                rel="noopener noreferrer"
                                className="x8-btn x8-btn--sm x8-btn--gold w-full sm:w-auto"
                            >
                                Read Full Article
                            </a>
                        </div>
                    </div>
                </div>
            </main>

            <SiteFooter />
        </div>
    );
}
