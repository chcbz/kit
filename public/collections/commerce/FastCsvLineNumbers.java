import de.siegmar.fastcsv.reader.CsvParseException;
import de.siegmar.fastcsv.reader.CsvReader;
import java.io.IOException;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

// Java 17, de.siegmar:fastcsv:4.4.1. A synthetic parser comparison, not a repair.
public class FastCsvLineNumbers {
    private static final String CSV =
        "id,notes\na,\"start\n\nend\"\n\n,\n\"\",\"\"\n ,  \nb,done\n";

    public static void main(String[] args) throws IOException {
        Locale.setDefault(Locale.ROOT);
        inspect(true, List.of(1L, 2L, 6L, 7L, 8L, 9L));
        inspect(false, List.of(1L, 2L, 5L, 6L, 7L, 8L, 9L));
        // Mutate only physical line 6, adding a third field.
        String extra = CSV.replace("\n,\n", "\n,,extra\n");
        try (var reader = CsvReader.builder().ofCsvRecord(extra)) {
            for (var row : reader) {
                // Trigger the default field-count check by consuming records.
            }
            throw new AssertionError("Expected the extra field to be rejected");
        } catch (CsvParseException e) {
            System.out.println("Modified line 6: " + e.getMessage());
            if (!"Record 6 has 3 fields, but first record had 2 fields".equals(e.getMessage())) {
                throw e;
            }
        }
    }

    private static void inspect(boolean skipEmpty, List<Long> expected) throws IOException {
        List<Long> starts = new ArrayList<>();
        try (var reader = CsvReader.builder()
                .skipEmptyLines(skipEmpty)
                .ofCsvRecord(CSV)) {
            for (var row : reader) {
                long line = row.getStartingLineNumber();
                starts.add(line);
                if (line == 2 && !"start\n\nend".equals(row.getField(1))) {
                    throw new AssertionError("The quoted blank line must survive");
                }
                if (line == 6 && row.getFieldCount() != 2) {
                    throw new AssertionError("The comma row must have two fields");
                }
            }
        }
        System.out.println("skipEmptyLines(" + skipEmpty + "): " + starts);
        if (!expected.equals(starts)) throw new AssertionError("Unexpected record starts");
    }
}
