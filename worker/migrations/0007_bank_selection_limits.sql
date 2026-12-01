UPDATE banks SET selection_limit = CASE name
  WHEN 'Сбербанк' THEN 3
  WHEN 'Яндекс' THEN 5
  WHEN 'ОТП' THEN 4
  WHEN 'Tbank' THEN 4
  WHEN 'Miles' THEN 4
  WHEN 'Озон' THEN 4
  ELSE selection_limit
END
WHERE name IN ('Сбербанк', 'Яндекс', 'ОТП', 'Tbank', 'Miles', 'Озон');

INSERT OR IGNORE INTO banks (name, selection_limit) VALUES ('Miles', 4);
