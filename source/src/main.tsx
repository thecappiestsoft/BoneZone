import { createRoot } from 'react-dom/client';
import App from './App';
import { Phone, isPhone } from './room/Phone';
import './styles/app.css';
import './room/room.css';
import './styles/phone.css';
import './cappy-a11y.css';
import './cappy-a11y.js';

// link z kodu QR albo #dolacz = ekran ucznia; zmiana adresu przełącza widok od nowa
const phone = isPhone();
window.addEventListener('hashchange', () => { if (phone || isPhone()) location.reload(); });
createRoot(document.getElementById('root')!).render(phone ? <Phone /> : <App />);
