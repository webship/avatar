<?php

declare(strict_types=1);

namespace Drupal\avatar;

/**
 * Cities an avatar may fly to in 3D, each at a place people know it by.
 *
 * The list is kept here, so a city is shown without asking a geocoding
 * service: what people ask about never leaves the site.
 */
final class AvatarCities {

  /**
   * The cities: name, latitude, longitude, zoom and the camera's bearing.
   */
  public const CITIES = [
    'paris' => ['Paris', 48.8584, 2.2945, 16.2, 40],
    'london' => ['London', 51.5007, -0.1246, 16.2, 70],
    'new york' => ['New York', 40.7484, -73.9857, 15.6, 30],
    'tokyo' => ['Tokyo', 35.6586, 139.7454, 15.8, 20],
    'rome' => ['Rome', 41.8902, 12.4922, 16.4, 50],
    'dubai' => ['Dubai', 25.1972, 55.2744, 15.6, 120],
    'cairo' => ['Cairo', 29.9792, 31.1342, 15.2, 60],
    'amman' => ['Amman', 31.9544, 35.9349, 16, 10],
    'jerusalem' => ['Jerusalem', 31.7767, 35.2345, 16.2, 80],
    'istanbul' => ['Istanbul', 41.0086, 28.9802, 16.2, 30],
    'barcelona' => ['Barcelona', 41.4036, 2.1744, 16.4, 60],
    'berlin' => ['Berlin', 52.5163, 13.3777, 16.2, 100],
    'madrid' => ['Madrid', 40.4180, -3.7143, 16, 40],
    'athens' => ['Athens', 37.9715, 23.7257, 16.2, 30],
    'sydney' => ['Sydney', -33.8568, 151.2153, 16, 120],
    'san francisco' => ['San Francisco', 37.8199, -122.4783, 15, 150],
    'chicago' => ['Chicago', 41.8789, -87.6359, 15.6, 60],
    'rio de janeiro' => ['Rio de Janeiro', -22.9519, -43.2105, 15.4, 200],
    'moscow' => ['Moscow', 55.7539, 37.6208, 16, 40],
    'beijing' => ['Beijing', 39.9163, 116.3972, 15.6, 0],
    'singapore' => ['Singapore', 1.2834, 103.8607, 16, 250],
    'hong kong' => ['Hong Kong', 22.2934, 114.1719, 15.4, 160],
    'mumbai' => ['Mumbai', 18.9220, 72.8347, 16.2, 90],
    'riyadh' => ['Riyadh', 24.7114, 46.6744, 15.8, 30],
    'doha' => ['Doha', 25.2854, 51.5310, 15.6, 50],
    'toronto' => ['Toronto', 43.6426, -79.3871, 15.8, 20],
    'los angeles' => ['Los Angeles', 34.0522, -118.2437, 15.4, 30],
    'washington' => ['Washington', 38.8895, -77.0353, 15.6, 90],
    'amsterdam' => ['Amsterdam', 52.3600, 4.8852, 16.2, 30],
    'vienna' => ['Vienna', 48.2085, 16.3731, 16.2, 40],
    'prague' => ['Prague', 50.0870, 14.4208, 16.2, 60],
    'lisbon' => ['Lisbon', 38.7078, -9.1365, 16, 20],
    'venice' => ['Venice', 45.4340, 12.3388, 16.2, 30],
    'kyoto' => ['Kyoto', 34.9671, 135.7727, 15.8, 40],
    'seoul' => ['Seoul', 37.5512, 126.9882, 15.4, 20],
    'cape town' => ['Cape Town', -33.9068, 18.4207, 15, 200],
    'marrakech' => ['Marrakech', 31.6258, -7.9891, 16.2, 40],
    'mexico city' => ['Mexico City', 19.4326, -99.1332, 16, 30],
    'buenos aires' => ['Buenos Aires', -34.6037, -58.3816, 15.8, 40],
    'stockholm' => ['Stockholm', 59.3251, 18.0711, 16, 30],
  ];

  /**
   * Returns how to show a city, or NULL when it is not on the list.
   *
   * @param string $name
   *   The city's name, in any case.
   *
   * @return array|null
   *   name, lat, lon, zoom and bearing.
   */
  public static function find(string $name): ?array {
    $key = mb_strtolower(trim(preg_replace('/[^\p{L}\s-]+/u', '', $name)));
    $key = preg_replace('/\s+/u', ' ', $key);
    if (!isset(self::CITIES[$key])) {
      return NULL;
    }
    [$label, $lat, $lon, $zoom, $bearing] = self::CITIES[$key];
    // A little wider than the landmark alone, for a sense of the city.
    return ['name' => $label, 'lat' => $lat, 'lon' => $lon, 'zoom' => $zoom - 0.6, 'bearing' => $bearing];
  }

}
