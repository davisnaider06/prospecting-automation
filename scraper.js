const puppeteer = require('puppeteer-extra');
const StealthPlugin = require('puppeteer-extra-plugin-stealth');
const fs = require('fs');

puppeteer.use(StealthPlugin());

function deletarArquivo(caminhoDoArquivo) {
  fs.unlink(caminhoDoArquivo, (err) => {
    if (err) {
      console.error('Erro ao deletar o arquivo:', err);
      return;
    }
    console.log(`Arquivo ${caminhoDoArquivo} foi deletado com sucesso!`);
  });
}

(async () => {
  
  deletarArquivo('leads.json');
  const TERMO_BUSCA = 'Corretoras São José dos campos';
  const QTD_LEADS = 20; // Quantos você quer pegar hoje

  console.log('🚀 Iniciando Robô...');
  
  // Abre o navegador (headless: false para você ver acontecendo)
  const browser = await puppeteer.launch({ headless: false });
  const page = await browser.newPage();

  // Vai pro Google Maps
  await page.goto(`https://www.google.com/maps/search/${encodeURIComponent(TERMO_BUSCA)}`);
  
  // Espera carregar a lista lateral
  await page.waitForSelector('div[role="feed"]');

  console.log('⬇️ Rolando lista para carregar itens...');
  
  // Scroll infinito para carregar itens suficientes
  await page.evaluate(async (qtd) => {
    const wrapper = document.querySelector('div[role="feed"]');
    await new Promise((resolve) => {
      var totalHeight = 0;
      var distance = 1000;
      var timer = setInterval(() => {
        var scrollHeight = wrapper.scrollHeight;
        wrapper.scrollBy(0, distance);
        totalHeight += distance;
        // Pega a quantidade de itens carregados
        const items = document.querySelectorAll('div[role="article"]').length;
        if (items >= qtd) {
          clearInterval(timer);
          resolve();
        }
      }, 1000);
    });
  }, QTD_LEADS);

  console.log('🔍 Extraindo dados...');
  
  // Extração dos dados
  const leads = await page.evaluate(() => {
    const items = Array.from(document.querySelectorAll('div[role="article"]'));
    
    return items.map(item => {
      // Pega o texto completo do card para procurar telefone
      const text = item.innerText;
      
      // Lógica para achar telefone (Padrão (XX) XXXX-XXXX)
      const phoneRegex = /\(?\d{2}\)?\s?\d{4,5}-?\d{4}/;
      const phoneMatch = text.match(phoneRegex);
      
      // Verifica se tem botão de site (O Google Maps mostra "Website" ou ícone de globo)
      // Essa classe muda sempre, então procuramos por links que não sejam de rota
      const links = Array.from(item.querySelectorAll('a'));
      const hasWebsite = links.some(link => link.href && !link.href.includes('google.com') && !link.href.includes('maps'));

      // Pega o nome (aria-label costuma ser o nome da loja)
      let title = item.getAttribute('aria-label');
      if (!title && text) title = text.split('\n')[0]; // Fallback

      return {
        nome: title,
        telefone: phoneMatch ? phoneMatch[0] : null,
        tem_site: hasWebsite,
        texto_completo: text // Debug caso precise
      };
    });
  });

  // Filtra: Remove quem não tem telefone e limita a 20
  const leadsValidos = leads
    .filter(l => l.telefone) // Só quem tem zap
    .slice(0, QTD_LEADS);    // Só os 20 primeiros

  console.log(`✅ Sucesso! ${leadsValidos.length} leads encontrados.`);
  
  // Salva num arquivo JSON
  fs.writeFileSync('leads.json', JSON.stringify(leadsValidos, null, 2));
  console.log('📁 Dados salvos em leads.json');

  await browser.close();
})();