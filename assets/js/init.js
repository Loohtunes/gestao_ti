// Tema aplicado imediatamente para evitar flash de tela branca
initDarkMode();

// ===== INIT — Inicialização da aplicação =====

// checkLoginStatus é da tela de Chamados; Menu, Configurações e Login têm a própria inicialização
document.addEventListener('DOMContentLoaded', () => {
  if (document.getElementById('current-attendant')) checkLoginStatus();
});
