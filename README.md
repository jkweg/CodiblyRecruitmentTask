# Planer ładowania

Planer ładowania to aplikacja przygotowana w ramach zadania rekrutacyjnego Codibly IT Academy. Pomaga kierowcy odpowiedzieć na dwa pytania: kiedy w prognozowanym miksie jest najwięcej czystej energii i czy w tym terminie znajdzie wolną ładowarkę.

Użytkownik może porównać miks energetyczny Wielkiej Brytanii dla trzech dni, wyszukać najczystsze okno na od jednej do sześciu godzin i sprawdzić dostępność wszystkich ładowarek w tym przedziale. Może również wybrać własny termin, zobaczyć go w kalendarzu i anulować rezerwację.

- [Otwórz publiczną aplikację](https://codibly-recruitment-task-beta.vercel.app/)
- [Zobacz repozytorium](https://github.com/jkweg/CodiblyRecruitmentTask)

Po dłuższym okresie bez ruchu pierwsze pobranie danych może potrwać około 1–2 minut ze względu na start backendu na Renderze.

## Decyzje projektowe

### Podział aplikacji i odpowiedzialności

Wybrałem React z TypeScriptem i Vite dla frontendu oraz Javę 21 ze Spring Bootem dla backendu. Frontend jest odpowiedzialny za wybór dat, wizualizację prognozy i obsługę stanów interfejsu. Backend wyznacza rekomendowane okno, weryfikuje dane wejściowe i rozstrzyga, czy rezerwację można zapisać. Całość znajduje się w jednym repozytorium, z osobnymi katalogami `frontend/` i `backend/`, więc obie części można rozwijać, testować i wdrażać niezależnie.

W backendzie kontrolery definiują kontrakt HTTP, serwisy prowadzą operacje biznesowe, a repozytoria wykonują zapytania do PostgreSQL. Publiczne odpowiedzi używają jawnych rekordów danych. Przykładowo odpowiedź z listą ładowarek zawiera identyfikator, nazwę i lokalizację. Dzięki temu zmiana encji bazy nie rozszerza przypadkiem odpowiedzi widocznej w przeglądarce.

Po stronie Reacta formularz przechowuje wybór użytkownika, hook rezerwacji zarządza sesją i stanem operacji, a moduł API wysyła żądania i interpretuje odpowiedzi. Gdy serwer zgłasza konflikt, hook może odświeżyć kalendarz, a formularz zachowuje wpisane wartości. Ten podział ułatwia zmianę wyglądu widoku bez ingerencji w obsługę sesji.

### Granice prognozy i sposób liczenia okna

Miks dzienny obejmuje dziś, jutro i pojutrze. W wymaganiu dotyczącym wyszukiwania „dwa kolejne dni” interpretuję jako jutro i pojutrze. Granice dni wyznaczam w `Europe/London`, ponieważ dane dotyczą brytyjskiej sieci energetycznej. W interfejsie podaję tę strefę, aby użytkownik wiedział, jak odczytać i wpisać godzinę.

Prognoza składa się z półgodzinnych przedziałów. Przed obliczeniami backend porządkuje je według czasu, usuwa duplikaty i pomija nieprawidłowe wpisy. Miks dzienny i wyszukiwanie korzystają z tych samych reguł. Czysta energia to udział biomasy, energii jądrowej, wody, wiatru i słońca. Niewielkie przekroczenie sumy udziałów spowodowane zaokrągleniami jest dopuszczalne, a udział czystej energii raportowany dla przedziału pozostaje w granicach od 0% do 100%.

Dla miksu dziennego liczę średnią z poprawnych przedziałów i pokazuję pokrycie prognozy. Dzień bez danych nie jest uwzględniany w rankingu. Wyszukiwanie ma ostrzejszą regułę. Do rekomendacji trzygodzinnej potrzeba sześciu przylegających przedziałów. Jeżeli brakuje jednego z nich, aplikacja rozpatruje kolejne okna. Składanie rekomendacji z rozłącznych fragmentów mogłoby sugerować termin, dla którego nie znamy miksu przez cały okres ładowania.

Spośród pełnych okien wybieram to z najwyższym średnim udziałem czystej energii. Przy remisie wygrywa wcześniejszy start, dzięki czemu wynik jest deterministyczny. Ciągłość i długość są liczone na podstawie rzeczywistych momentów w czasie. Okno może więc przejść przez północ lub zmianę czasu i nadal mieć wybraną liczbę godzin.

### Awaria dostawcy i brak pełnego okna

Poprawna, lecz zbyt krótka prognoza daje inny wynik niż nieudane połączenie z dostawcą. W pierwszym przypadku użytkownik widzi informację, że w dostępnych danych nie znaleziono pełnego okna. W drugim interfejs pokazuje błąd pobrania. Ta różnica ma praktyczne znaczenie. Przy krótkiej prognozie można spróbować wyszukać krótsze okno, a przy awarii można ponowić odczyt.

Klient Carbon Intensity rozpoznaje przyczynę błędu i po przekroczeniu czasu oczekiwania ponawia odczyt najwyżej raz. Limit nowego połączenia wynosi trzy sekundy, a oczekiwanie na odpowiedź w jednej próbie jest ograniczone do pięciu sekund. Takie podejście daje szansę na odzyskanie danych po przejściowym problemie i ogranicza czas oczekiwania przy dłuższej awarii. Rezerwacje korzystają z własnych endpointów, więc pozostają dostępne podczas problemów z prognozą.

### Spójność rezerwacji przy równoczesnych żądaniach

Ładowarki i rezerwacje przechowuję w PostgreSQL na Supabase. Flyway odtwarza schemat i dodaje trzy przykładowe ładowarki. Ta sama historia migracji służy do przygotowania środowiska lokalnego, testowego i wdrożonego.

Samo sprawdzenie dostępności przed zapisem pozostawia moment, w którym dwa żądania mogą jednocześnie zobaczyć ten sam termin jako wolny. Dlatego backend blokuje wiersz wybranej ładowarki i w tej samej transakcji sprawdza kolizję oraz zapisuje rezerwację. Drugie żądanie sprawdza zajętość po zakończeniu pierwszej transakcji. Blokada dotyczy konkretnej ładowarki, więc inne ładowarki mogą być rezerwowane niezależnie.

Przedziały są półotwarte. Jeśli pierwsza rezerwacja trwa od 10:00 do 11:00, kolejna może zacząć się o 11:00. Ta sama reguła obowiązuje przy dodawaniu rezerwacji i odczycie kalendarza. Pozwala to uniknąć sytuacji, w której kalendarz pokazuje termin jako wolny, a backend odrzuca go z powodu samego zetknięcia granic.

### Anonimowa własność i wdrożenie

Wybrałem anonimową sesję, żeby użytkownik mógł od razu przejść do rezerwacji. Losowy identyfikator właściciela znajduje się w ciasteczku `HttpOnly` z flagą `Secure` na HTTPS. Backend używa go przy wyświetlaniu i anulowaniu własnych rezerwacji. Publiczny kalendarz pokazuje jedynie zajęte przedziały. Wyczyszczenie ciasteczka powoduje utratę dostępu do anonimowej listy rezerwacji.

Frontend na Vercelu korzysta ze względnych adresów `/api`, które przekazuje do Spring Boota na Renderze. Dzięki temu przeglądarka używa tego samego publicznego adresu dla strony i żądań API, również podczas obsługi ciasteczka właściciela. Lokalnie Vite przekazuje te same żądania do backendu na porcie `8080`. Formularze korzystają więc z tych samych ścieżek w obydwu środowiskach.

## Dlaczego wybrałem te testy

Priorytetem były sytuacje, w których błąd może dać użytkownikowi mylący wynik albo zmienić stan rezerwacji. Testy backendu sprawdzają poprawność obliczeń i reguł zapisu. Testy frontendu sprawdzają, czy przeglądarka pokazuje właściwy stan także wtedy, gdy odpowiedź przyjdzie późno lub jedna z operacji się nie powiedzie.

### Backend

- **Poprawność obliczeń na nieidealnych danych.** Testy obejmują luki, duplikaty, niepełne dni, remis oraz okna przez północ i zmianę czasu. Sprawdzam również, czy okno może kończyć się dokładnie na granicy horyzontu. To przypadki, w których łatwo pomylić granice zakresu i zwrócić przedział o niewłaściwej długości. Wstrzykiwany zegar pozwala sprawdzić londyńską północ niezależnie od daty uruchomienia testu.
- **Zachowanie po awarii dostawcy.** Lokalny serwer HTTP symuluje opóźnioną odpowiedź, uszkodzone dane i sukces po ponowieniu. W ten sposób mogę sprawdzić liczbę prób i czas oczekiwania. Osobno weryfikuję, że pusta prognoza i awaria dostawcy zwracają różne odpowiedzi. Od tego rozróżnienia zależy komunikat, który zobaczy użytkownik.
- **Współbieżność na PostgreSQL.** Najważniejszy test rezerwacji prowadzi dwie osobne transakcje, które próbują zapisać ten sam termin. Oczekiwany wynik to jedna odpowiedź `201`, jedna odpowiedź `409` i jeden rekord w bazie. Używam rzeczywistego PostgreSQL, ponieważ sprawdzana blokada i widoczność zapisu zależą od zachowania bazy.
- **Granice API i własność danych.** Testy HTTP sprawdzają odrzucenie wartości o nieprawidłowym typie, terminu w przeszłości i czasu bez offsetu. Testy integracyjne potwierdzają, że drugi właściciel nie może odczytać cudzej rezerwacji ze swojej listy ani jej anulować, a anulowanie własnej zwalnia termin. Osobny test listy ładowarek chroni jej publiczny kształt JSON.

### Frontend

- **Zachowanie widoczne dla użytkownika.** Testy z Vitest i Testing Library wybierają dzień, odczytują legendę, wysyłają formularz i sprawdzają widoczne komunikaty. Dzięki temu zmiana układu lub wydzielenie hooka może przejść bez przepisywania testów, jeśli zachowanie dla użytkownika pozostaje poprawne.
- **Spóźnione i częściowe odpowiedzi.** Symuluję sytuację, w której użytkownik zmienia długość ładowania albo ładowarkę, zanim wcześniejszy odczyt się zakończy. Stara odpowiedź nie może zastąpić aktualnej rekomendacji, listy dostępności ani kalendarza. Gdy sprawdzenie jednej ładowarki się nie powiedzie, pozostałe wyniki powinny nadal być widoczne.
- **Pierwsza sesja, wielokrotne kliknięcia i konflikt.** Testy sprawdzają, że pierwszy zapis czeka na inicjalizację sesji, a dwa szybkie wywołania wysyłają pojedynczą operację. Przy konflikcie formularz ma zachować wybór. Po udanym zapisie lub anulowaniu lista i kalendarz muszą się zaktualizować bez przeładowania strony.

Ostatnie udokumentowane przebiegi obejmują **62 zaliczone testy backendu oraz 22 testy frontendu**. Ręczny odbiór wdrożenia uzupełnił testy automatyczne o pracę na rzeczywistej prognozie, porównanie dostępności z kalendarzem oraz zapis, konflikt i anulowanie w dwóch osobnych sesjach przeglądarki.

## Dodatki i ich wpływ na użyteczność

### Dostępność bezpośrednio pod rekomendacją

Po znalezieniu okna przycisk **„Sprawdź dostępne ładowarki”** odczytuje zajętość wszystkich stacji dokładnie dla wskazanego przedziału. Przykładowo, jeśli rekomendacja obejmuje 04:00–07:00, a jedna ładowarka jest zajęta od 02:30 do 07:30, użytkownik od razu widzi jej status i może rozważyć pozostałe stacje. Oszczędza to ręczne przełączanie każdej ładowarki i porównywanie godzin w kalendarzu.

Wyniki mają kolorowe plakietki z pełnymi etykietami, w tym osobny stan dla błędu odczytu. Sprawdzenie pokazuje dostępność w danej chwili. Przy właściwym zapisie backend ponownie weryfikuje kolizję.

### Porównanie dni i szczegóły miksu

Karty trzech dni pokazują datę, udział czystej energii i pokrycie prognozy. Wybrany dzień jest wyróżniony inaczej niż dzień z najwyższym udziałem, więc użytkownik może oglądać szczegóły jednego dnia i nadal widzieć, który dzień wypadł najlepiej. Wykres pierścieniowy daje szybki obraz proporcji, a legenda pokazuje dokładne wartości i nazwy źródeł.

### Kalendarz z osią doby i właściwym kontekstem

Kalendarz oferuje widok jednego lub siedmiu dni. Pasek doby pozwala szybko zauważyć zajęte odcinki, a tekst pod nim podaje dokładne godziny. Przedziały przechodzące przez północ są pokazane w odpowiednich dniach. Widoczna nazwa i lokalizacja ładowarki pozwalają upewnić się, że kalendarz dotyczy właściwej stacji, nawet po przewinięciu strony.

### Spójna obsługa na telefonie i klawiaturą

Na wąskim ekranie formularz i kalendarz układają się w jednej kolumnie. Odnośniki w nagłówku prowadzą do odpowiedniej sekcji i ustawiają fokus na polu, od którego można zacząć. Widoczny fokus i tekstowe oznaczenia statusów ułatwiają obsługę klawiaturą i odczyt informacji bez polegania wyłącznie na kolorze.

## Uruchomienie lokalne i polecenia testowe

Potrzebujesz JDK 21, Node.js 24 z npm i lokalnego PostgreSQL. Sklonuj repozytorium i przygotuj lokalne bazy `codibly` oraz `codibly_test`. Użytkownik bazy musi mieć uprawnienia do tworzenia tabel. Przykładowy plik `backend/.env`:

```properties
spring.datasource.url=jdbc:postgresql://127.0.0.1:5432/codibly
spring.datasource.username=codibly_local
spring.datasource.password=local-dev-only
```

- **Backend:** z katalogu `backend` uruchom `.\gradlew.bat bootRun` na Windows lub `sh ./gradlew bootRun` na macOS i Linuksie. Flyway przygotuje schemat i przykładowe ładowarki.
- **Frontend:** z katalogu `frontend` uruchom `npm ci`, a następnie `npm run dev`. Otwórz adres z konsoli Vite, zwykle [http://localhost:5173](http://localhost:5173).
- **Testy backendu:** skonfiguruj `CODIBLY_TEST_DB_PORT`, `CODIBLY_TEST_DB_USER` i `CODIBLY_TEST_DB_PASSWORD` dla osobnej lokalnej bazy `codibly_test`. W terminalu testowym pozostaw nieustawione `SPRING_DATASOURCE_*` i `SPRING_FLYWAY_*`. Z katalogu `backend` uruchom `.\gradlew.bat test` lub `sh ./gradlew test`.
- **Testy i build frontendu:** z katalogu `frontend` uruchom `npm test`, `npm run lint` i `npm run build`.
