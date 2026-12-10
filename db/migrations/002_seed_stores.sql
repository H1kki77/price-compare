-- чотири мережі, з яких збираються ціни
INSERT INTO stores (code, name, website) VALUES
    ('atb',    'АТБ',    'https://www.atbmarket.com'),
    ('silpo',  'Сільпо', 'https://silpo.ua'),
    ('novus',  'Novus',  'https://novus.zakaz.ua'),
    ('auchan', 'Ашан',   'https://auchan.zakaz.ua')
ON CONFLICT (code) DO NOTHING;

INSERT INTO categories (name) VALUES
    ('Молочні продукти та яйця'), ('Хліб і випічка'), ('Крупи, макарони, борошно'),
    ('М''ясо та ковбаси'), ('Риба'), ('Овочі та фрукти'), ('Бакалія'),
    ('Солодощі'), ('Напої'), ('Побутова хімія та гігієна')
ON CONFLICT (name) DO NOTHING;
