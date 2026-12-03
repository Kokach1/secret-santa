import PropTypes from 'prop-types';

export default function SiteFooter({ dark = false }) {
    return (
        <footer
            className={`w-full px-4 sm:px-6 py-4 text-xs flex items-center justify-between gap-2 bg-transparent ${
                dark ? 'text-gray-400' : 'text-gray-500'
            }`}
        >
            <span>v2.7.0</span>
            <span>© iedccekgr</span>
        </footer>
    );
}

SiteFooter.propTypes = {
    dark: PropTypes.bool,
};
