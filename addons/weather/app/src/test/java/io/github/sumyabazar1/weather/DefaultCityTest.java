package io.github.sumyabazar1.weather;

import org.junit.Test;
import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNull;

public class DefaultCityTest {
    @Test public void parsesValidCoordinates() {
        assertEquals(-6.2886, WeatherActivity.parseDefaultCoord("-6.2886", -90.0, 90.0), 1e-6);
        assertEquals(106.7179, WeatherActivity.parseDefaultCoord(" 106.7179 ", -180.0, 180.0), 1e-6);
    }

    @Test public void rejectsBlankMalformedOrOutOfRangeCoordinates() {
        assertNull(WeatherActivity.parseDefaultCoord(null, -90.0, 90.0));
        assertNull(WeatherActivity.parseDefaultCoord("", -90.0, 90.0));
        assertNull(WeatherActivity.parseDefaultCoord("abc", -90.0, 90.0));
        assertNull(WeatherActivity.parseDefaultCoord("NaN", -90.0, 90.0));
        assertNull(WeatherActivity.parseDefaultCoord("91.0", -90.0, 90.0));
        assertNull(WeatherActivity.parseDefaultCoord("-181.0", -180.0, 180.0));
    }
}
