// Credenciales de acceso
const USER_ADMIN = "admin";
const PASS_ADMIN = "Instruccion2026"; 

// 1. Manejo del Login
const loginForm = document.getElementById('login-form');
if (loginForm) {
    loginForm.addEventListener('submit', function(e) {
        e.preventDefault();
        const usr = document.getElementById('usuario').value.trim();
        const pwd = document.getElementById('password').value.trim();
        const errorMsg = document.getElementById('error-msg');

        if (usr === USER_ADMIN && pwd === PASS_ADMIN) {
            sessionStorage.setItem('avsec_admin_logged', 'true');
            window.location.href = 'admin.html';
        } else {
            errorMsg.classList.remove('hidden');
        }
    });
}

// 2. Protección de la página admin.html
function verificarSesionAdmin() {
    const estaLogueado = sessionStorage.getItem('avsec_admin_logged');
    if (estaLogueado !== 'true') {
        window.location.href = 'login.html';
    }
}

// 3. Cerrar Sesión
function cerrarSesion() {
    sessionStorage.removeItem('avsec_admin_logged');
    window.location.href = 'login.html';
}