import { useEffect, useRef } from 'react';
import PropTypes from 'prop-types';

export default function PixelSprite({ name, scale = 3, className = '' }) {
    const containerRef = useRef(null);

    useEffect(() => {
        if (containerRef.current && window.X8?.sprites?.mount) {
            // Re-render sprite if name or scale changed
            const span = containerRef.current.querySelector('.x8-sprite');
            if (span) {
                span.innerHTML = '';
                delete span.dataset.mounted;
            }
            window.X8.sprites.mount(containerRef.current);
        }
    }, [name, scale]);

    return (
        <span ref={containerRef} className={`inline-flex items-center justify-center ${className}`}>
            <span className="x8-sprite" data-sprite={name} data-scale={scale} aria-hidden="true" />
        </span>
    );
}

PixelSprite.propTypes = {
    name: PropTypes.string.isRequired,
    scale: PropTypes.number,
    className: PropTypes.string,
};
