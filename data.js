/* ГЕО-РЕЕСТР — демо-данные v1 (ЗАГЛУШКИ).
   Когда в Supabase появится таблица catalog_companies (SQL.txt), сайт автоматически
   начнёт читать компании из базы; пока базы нет или она пуста — показывается это демо.
   Дашa: заменяйте по своим исследованиям. */
window.GEOREESTR_DEMO = {
  sectors: [
    { slug: 'nedvizhimost', name: 'Недвижимость' },
    { slug: 'kliniki', name: 'Медицина и клиники' },
    { slug: 'ecommerce', name: 'E-commerce' },
    { slug: 'obrazovanie', name: 'Образование' },
    { slug: 'autoprodazhi', name: 'Авто' },
    { slug: 'restorany', name: 'Рестораны и HoReCa' }
  ],
  companies: [
    { id: 'demo-1', name: 'Демо-компания «Альфа»', sector: 'nedvizhimost', website: '', dfi: 7, description: 'Заглушка для демонстрации карточки. Заменяется реальной компанией из исследования Дашы.', researched: '2026-12-01' },
    { id: 'demo-2', name: 'Демо-компания «Бета»', sector: 'kliniki', website: '', dfi: 5, description: 'Заглушка: как выглядит компания со средним DFI.', researched: '2026-12-01' },
    { id: 'demo-3', name: 'Демо-компания «Гамма»', sector: 'ecommerce', website: '', dfi: 8, description: 'Заглушка: сильно видимая в нейросетях компания.', researched: '2026-11-30' },
    { id: 'demo-4', name: 'Демо-компания «Дельта»', sector: 'obrazovanie', website: '', dfi: 3, description: 'Заглушка: слабо видимая компания — кандидат на GEO-апгрейд.', researched: '2026-11-30' }
  ]
};
