import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, FileText, Loader2 } from 'lucide-react';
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
        <div className="min-h-screen flex flex-col justify-between bg-[url('https://www.transparenttextures.com/patterns/snow.png')] bg-christmas-red/10 px-4 pt-6">
            <main className="w-full max-w-2xl mx-auto flex-1 flex items-center justify-center py-4">
                <div className="bg-white p-6 sm:p-8 rounded-2xl shadow-xl w-full border-t-8 border-christmas-green">
                    <div className="flex items-center justify-between gap-3 mb-6">
                        <div className="flex items-center gap-2.5">
                            <FileText className="w-6 h-6 text-christmas-red shrink-0" />
                            <h1 className="text-2xl sm:text-3xl font-christmas font-bold text-christmas-red">
                                Terms &amp; Conditions
                            </h1>
                        </div>
                        <button
                            type="button"
                            onClick={() => navigate(-1)}
                            className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-gray-600 hover:text-gray-900 bg-gray-100 hover:bg-gray-200 px-3 py-1.5 rounded-lg transition shrink-0"
                        >
                            <ArrowLeft className="w-4 h-4" /> Back
                        </button>
                    </div>

                    {loading ? (
                        <div className="py-10 flex items-center justify-center gap-2 text-gray-500 text-sm">
                            <Loader2 className="w-5 h-5 animate-spin" /> Loading Terms &amp; Conditions...
                        </div>
                    ) : (
                        <div className="text-sm sm:text-base text-gray-700 whitespace-pre-wrap leading-relaxed bg-gray-50 p-4 sm:p-5 rounded-xl border border-gray-200">
                            {content}
                        </div>
                    )}
                </div>
            </main>

            <SiteFooter />
        </div>
    );
}
