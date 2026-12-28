import com.sun.net.httpserver.HttpServer;
import java.io.*;
import java.net.*;
import java.nio.file.*;
import java.math.*;
import java.util.*;
import static java.nio.charset.StandardCharsets.UTF_8;

public class Ledger {
    static final List<String> CATEGORIES = List.of("Market", "Restaurant", "Online", "Fuel", "Electronics");
    static final int LIMIT = 100;
    static final int MAX_BYTES = 262144;
    static final BigDecimal NIGHT_LIMIT = new BigDecimal("1000");

    record Transaction(int day, int hour, String category, BigDecimal amount) {}
    final List<Transaction> rows = new ArrayList<>();
    final List<String> errors = new ArrayList<>();
    final Map<String, BigDecimal> totals = new LinkedHashMap<>();
    BigDecimal sum = BigDecimal.ZERO;
    Transaction largest;

    static Transaction parse(String line) {
        String[] fields = line.strip().split("\\s+");
        if (fields.length != 4) throw new IllegalArgumentException("Expected day hour category amount");
        int day = Integer.parseInt(fields[0]);
        int hour = Integer.parseInt(fields[1]);
        if (day < 1 || day > 31) throw new IllegalArgumentException("Day must be 1–31");
        if (hour < 0 || hour > 23) throw new IllegalArgumentException("Hour must be 0–23");
        if (!CATEGORIES.contains(fields[2])) throw new IllegalArgumentException("Unknown category");
        if (!fields[3].matches("-?[0-9]{1,10}([.][0-9]{1,2})?"))
            throw new IllegalArgumentException("Expected a TL amount with up to two decimals");
        BigDecimal amount = new BigDecimal(fields[3]);
        if (amount.signum() <= 0) throw new IllegalArgumentException("Amount must be positive");
        return new Transaction(day, hour, fields[2], amount);
    }

    Ledger(String input) {
        for (String category : CATEGORIES) totals.put(category, BigDecimal.ZERO);
        int lineNumber = 0;
        for (String line : input.split("\\R")) {
            lineNumber++;
            if (line.isBlank()) continue;
            if (rows.size() == LIMIT) {
                errors.add("Limit reached: only the first 100 valid rows were loaded.");
                break;
            }
            try {
                Transaction row = parse(line);
                rows.add(row);
                sum = sum.add(row.amount);
                totals.merge(row.category, row.amount, BigDecimal::add);
                if (largest == null || row.amount.compareTo(largest.amount) > 0) largest = row;
            } catch (NumberFormatException e) {
                errors.add("Line " + lineNumber + ": day and hour must be integers");
            } catch (IllegalArgumentException e) {
                errors.add("Line " + lineNumber + ": " + e.getMessage());
            }
        }
    }

    String reason(Transaction row) {
        // Compare before rounding the average, including at strict boundaries.
        boolean high = row.amount.multiply(BigDecimal.valueOf(rows.size()))
                .compareTo(sum.multiply(BigDecimal.valueOf(3))) > 0;
        boolean night = row.hour <= 5 && row.amount.compareTo(NIGHT_LIMIT) > 0;
        if (high && night) return "High + night";
        if (high) return "High amount";
        return night ? "Night spend" : "";
    }

    String describe(Transaction row) {
        return String.format(Locale.US, "Day %d  %02d:00  %-12s  %,.2f TL  %s",
                row.day, row.hour, row.category, row.amount, reason(row)).stripTrailing();
    }

    String section(int option) {
        if (rows.isEmpty()) return "No transactions to analyze.\n";
        StringBuilder out = new StringBuilder();
        if (option == 1) {
            out.append(String.format(Locale.US, "Total: %,.2f TL | Average: %,.2f TL%nFlagged for review:%n",
                    sum, sum.divide(BigDecimal.valueOf(rows.size()), 2, RoundingMode.HALF_UP)));
            int count = 0;
            for (Transaction row : rows) {
                if (!reason(row).isEmpty()) {
                    out.append(describe(row)).append('\n');
                    count++;
                }
            }
            out.append("Flags: ").append(count).append('\n');
        } else if (option == 2) {
            totals.forEach((key, amount) -> out.append(String.format(Locale.US, "%-12s %,.2f TL%n", key, amount)));
        } else if (option == 3) {
            out.append("Largest: ").append(describe(largest)).append('\n');
        }
        return out.toString();
    }

    String report() {
        StringBuilder out = new StringBuilder("MONTHLY CARD REVIEW\nValid rows: " + rows.size() + "\n");
        out.append(section(1));
        if (!rows.isEmpty()) out.append(section(2)).append(section(3));
        for (String error : errors) out.append(error).append('\n');
        return out.toString();
    }

    String json() {
        // Categories, reasons and diagnostics come exclusively from fixed strings.
        StringJoiner items = new StringJoiner(",");
        for (Transaction t : rows) {
            items.add("[%d,%d,\"%s\",%s,\"%s\"]".formatted(t.day,t.hour,t.category,t.amount,reason(t)));
        }
        StringJoiner warnings = new StringJoiner(",");
        for (String error : errors) warnings.add("\"" + error + "\"");
        return "{\"rows\":[" + items + "],\"errors\":[" + warnings + "]}";
    }

    static void serve() throws IOException {
        HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1", 8091), 0);
        Map<String,String> files = Map.of("/", "web/index.html", "/style.css", "web/style.css",
                "/app.js","web/app.js", "/sample","transactions.txt");
        server.createContext("/", exchange -> {
            try (exchange) {
                String path = exchange.getRequestURI().getPath();
                byte[] data;
                String type;
                if (path.equals("/analyze") || path.equals("/report")) {
                    if (!exchange.getRequestMethod().equals("POST")) {
                        exchange.sendResponseHeaders(405, -1);
                        return;
                    }
                    byte[] input = exchange.getRequestBody().readNBytes(MAX_BYTES + 1);
                    if (input.length > MAX_BYTES) {
                        exchange.sendResponseHeaders(413, -1);
                        return;
                    }
                    Ledger ledger = new Ledger(new String(input, UTF_8));
                    boolean report = path.equals("/report");
                    data = (report ? ledger.report() : ledger.json()).getBytes(UTF_8);
                    type = report ? "text/plain" : "application/json";
                } else if (files.containsKey(path)) {
                    data = Files.readAllBytes(Path.of(files.get(path)));
                    type = switch (path) {
                        case "/" -> "text/html";
                        case "/style.css" -> "text/css";
                        case "/app.js" -> "text/javascript";
                        default -> "text/plain";
                    };
                } else {
                    exchange.sendResponseHeaders(404,-1);
                    return;
                }
                exchange.getResponseHeaders().set("Content-Type",type + "; charset=utf-8");
                exchange.sendResponseHeaders(200,data.length);
                exchange.getResponseBody().write(data);
            }
        });
        server.start();
        System.out.println("Open http://127.0.0.1:8091");
    }

    public static void main(String[] args) throws IOException {
        if (args.length > 0 && args[0].equals("--web")) {
            serve();
            return;
        }
        Path path = Path.of(args.length == 0 ? "transactions.txt" : args[0]);
        Ledger ledger;
        try {
            ledger = new Ledger(Files.readString(path));
        } catch (IOException e) {
            System.err.println("Cannot read file: " + path);
            System.exit(1);
            return;
        }
        ledger.errors.forEach(System.out::println);
        if (ledger.rows.isEmpty()) {
            System.out.println(ledger.section(1));
            return;
        }
        Scanner console = new Scanner(System.in);
        while (true) {
            System.out.println("1 Flags   2 Categories   3 Largest   4 Save report   0 Exit");
            if (!console.hasNextLine()) return;
            String choice = console.nextLine().strip();
            switch (choice) {
                case "0" -> { return; }
                case "1","2","3" -> System.out.print(ledger.section(Integer.parseInt(choice)));
                case "4" -> {
                    Path output = Path.of("monthly_report.txt");
                    try {
                        if (Files.exists(output) && Files.isSameFile(output,path)) {
                            System.out.println("Choose a different input filename to protect the original.");
                            continue;
                        }
                        Files.writeString(output,ledger.report());
                        System.out.println("Saved " + output);
                    } catch (IOException e) {
                        System.err.println("Could not save report: " + e.getMessage());
                    }
                }
                default -> System.out.println("Invalid choice!");
            }
        }
    }
}
