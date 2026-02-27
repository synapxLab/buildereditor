type LayoutOptions = {
  title: string;
  content: string;
};

export function renderLayout({ title, content }: LayoutOptions): string {
  return `
    <div class="page">
      <header class="header">
        <div class="container header__inner">
          <strong>${title}</strong>
          <nav class="nav">
            <a href="/">Accueil</a>
          </nav>
        </div>
      </header>

      <main class="main">
        <div class="container">
          ${content}
        </div>
      </main>

      <footer class="footer">
        <div class="container">
          <small>© ${new Date().getFullYear()}</small>
        </div>
      </footer>
    </div>
  `;
}