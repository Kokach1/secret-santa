import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import API_URL from '../config';
import SiteFooter from '../components/SiteFooter';

export default function TermsPage() {
    const navigate = useNavigate();
    const [content, setContent] = useState('');
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        fetch(`${API_URL}/auth/terms`)
            .then((res) => res.json())
            .then((data) => {
                setContent(data.content || 'Terms and Conditions are not available.');
            })
            .catch(() => {
                setContent('Unable to load Terms and Conditions right now. Please try again later.');
            })
            .finally(() => setLoading(false));
    }, []);

    return (
        <div className="min-h-screen flex flex-col justify-between px-3 sm:px-4 pt-6">
            <main className="w-full max-w-2xl mx-auto flex-1 flex items-center justify-center py-4">
                <div className="x8-window w-full">
                    <div className="x8-window__bar">
                        <span>Terms_and_Conditions.txt</span>
                        <span className="x8-window__dots" aria-hidden="true"><i /><i /><i /></span>
                    </div>
                    <div className="x8-window__body space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                            <h1 className="x8-h2" style={{ color: 'var(--x8-red-lo)', marginBottom: 0 }}>
                                Terms &amp; Conditions
                            </h1>
                            <button
                                type="button"
                                onClick={() => navigate(-1)}
                                className="x8-btn x8-btn--sm x8-btn--night shrink-0"
                            >
                                Back
                            </button>
                        </div>

                        {loading ? (
                            <div className="py-8 flex items-center justify-center gap-3">
                                <span className="x8-ld-ring" />
                                <span>Loading...</span>
                            </div>
                        ) : (
                            <div className="whitespace-pre-wrap break-words leading-relaxed p-3 sm:p-4 x8-px" style={{ '--bd': 'var(--x8-ink)', background: 'var(--x8-paper)', overflowWrap: 'anywhere' }}>
                                {content}
                            </div>
                        )}
                    </div>
                </div>
            </main>

            <SiteFooter />
        </div>
    );
}
