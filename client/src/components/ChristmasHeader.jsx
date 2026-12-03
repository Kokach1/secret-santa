import { useNavigate } from 'react-router-dom';
import PropTypes from 'prop-types';
import { useAuth } from '../context/useAuth';
import PixelSprite from './PixelSprite';

export default function ChristmasHeader({ user }) {
    const navigate = useNavigate();
    const { signOutAll } = useAuth();

    const handleLogout = async () => {
        await signOutAll();
        navigate('/login');
    };

    return (
        <header className="x8-navbar">
            <div className="x8-navbar__inner">
                <div className="x8-navbar__brand">
                    <PixelSprite name="gift" scale={2} />
                    <span>Secret Santa CEK</span>
                </div>

                <div className="x8-navbar__actions">
                    <span className="x8-navbar__user x8-hide-sm">
                        Welcome, {user?.name || 'Guest'}
                    </span>
                    <button
                        type="button"
                        onClick={handleLogout}
                        className="x8-btn x8-btn--sm x8-btn--night"
                        title="Logout"
                    >
                        Logout
                    </button>
                </div>
            </div>
            <div className="x8-lights" aria-hidden="true" />
        </header>
    );
}

ChristmasHeader.propTypes = {
    user: PropTypes.shape({
        name: PropTypes.string,
        role: PropTypes.string
    })
};
