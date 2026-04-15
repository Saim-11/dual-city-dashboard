$(document).ready(function () {

  const API_KEY = "0a0406e5cd2e390329d3bd6a8df5f5c8";
  const BASE_URL = "https://api.openweathermap.org";

  let isFahrenheit = false;
  let city1DataCache = null;
  let city2DataCache = null;
  let chart1Instance = null;
  let chart2Instance = null;

  function kelvinToCelsius(k) {
    return (k - 273.15).toFixed(1);
  }

  function kelvinToFahrenheit(k) {
    return ((k - 273.15) * 9 / 5 + 32).toFixed(1);
  }

  function convertTemp(kelvin) {
    return isFahrenheit ? kelvinToFahrenheit(kelvin) : kelvinToCelsius(kelvin);
  }

  function getUnitSymbol() {
    return isFahrenheit ? "°F" : "°C";
  }

  function getAqiInfo(aqi) {
    const map = {
      1: { label: "Good", cssClass: "aqi-good" },
      2: { label: "Fair", cssClass: "aqi-fair" },
      3: { label: "Moderate", cssClass: "aqi-moderate" },
      4: { label: "Poor", cssClass: "aqi-poor" },
      5: { label: "Very Poor", cssClass: "aqi-very-poor" }
    };
    return map[aqi] || { label: "Unknown", cssClass: "aqi-moderate" };
  }

  function getWeatherIconUrl(iconCode) {
    return `https://openweathermap.org/img/wn/${iconCode}@4x.png`;
  }

  function getWeatherGradient(weatherMain) {
    const gradients = {
      Clear: "linear-gradient(135deg, #f7971e, #ffd200)",
      Clouds: "linear-gradient(135deg, #606c88, #3f4c6b)",
      Rain: "linear-gradient(135deg, #4facfe, #00f2fe)",
      Drizzle: "linear-gradient(135deg, #89f7fe, #66a6ff)",
      Thunderstorm: "linear-gradient(135deg, #0f0c29, #302b63)",
      Snow: "linear-gradient(135deg, #e6dada, #274046)",
      Mist: "linear-gradient(135deg, #b993d6, #8ca6db)",
      Fog: "linear-gradient(135deg, #b993d6, #8ca6db)",
      Haze: "linear-gradient(135deg, #c9d6ff, #e2e2e2)",
      Smoke: "linear-gradient(135deg, #56ab2f, #a8e063)",
      Dust: "linear-gradient(135deg, #d4a373, #e9c46a)",
      Sand: "linear-gradient(135deg, #d4a373, #e9c46a)",
      Tornado: "linear-gradient(135deg, #434343, #000000)"
    };
    return gradients[weatherMain] || "linear-gradient(135deg, #667eea, #764ba2)";
  }

  function showAlert(message, type) {
    const iconMap = {
      danger: "fas fa-circle-exclamation",
      warning: "fas fa-triangle-exclamation",
      success: "fas fa-circle-check",
      info: "fas fa-circle-info"
    };
    const alertHtml = `
      <div class="alert alert-${type} alert-custom alert-dismissible fade show" role="alert">
        <i class="${iconMap[type] || iconMap.info}"></i>
        <span>${message}</span>
        <button type="button" class="btn-close" data-bs-dismiss="alert" aria-label="Close"></button>
      </div>`;
    $("#alert-container").html(alertHtml);
    setTimeout(function () {
      $("#alert-container .alert").alert("close");
    }, 6000);
  }

  function formatTime(timestamp) {
    const date = new Date(timestamp * 1000);
    return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  }

  function formatHistoryTime() {
    const now = new Date();
    return now.toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
  }

  function fetchCityCoords(cityName) {
    return $.ajax({
      url: `${BASE_URL}/geo/1.0/direct`,
      method: "GET",
      dataType: "json",
      data: {
        q: cityName,
        limit: 1,
        appid: API_KEY
      }
    });
  }

  function fetchWeather(lat, lon) {
    return $.ajax({
      url: `${BASE_URL}/data/2.5/weather`,
      method: "GET",
      dataType: "json",
      data: {
        lat: lat,
        lon: lon,
        appid: API_KEY
      }
    });
  }

  function fetchAirPollution(lat, lon) {
    return $.ajax({
      url: `${BASE_URL}/data/2.5/air_pollution`,
      method: "GET",
      dataType: "json",
      data: {
        lat: lat,
        lon: lon,
        appid: API_KEY
      }
    });
  }

  function fetchForecast(lat, lon) {
    return $.ajax({
      url: `${BASE_URL}/data/2.5/forecast`,
      method: "GET",
      dataType: "json",
      data: {
        lat: lat,
        lon: lon,
        appid: API_KEY
      }
    });
  }

  function fetchAllCityData(cityName) {
    const deferred = $.Deferred();

    fetchCityCoords(cityName)
      .done(function (geoData) {
        if (!geoData || geoData.length === 0) {
          deferred.reject({ customError: `City "${cityName}" not found. Please check the spelling and try again.` });
          return;
        }

        const { lat, lon, name, country, state } = geoData[0];

        $.when(
          fetchWeather(lat, lon),
          fetchAirPollution(lat, lon),
          fetchForecast(lat, lon)
        )
          .done(function (weatherRes, airRes, forecastRes) {
            deferred.resolve({
              geo: { lat, lon, name, country, state },
              weather: weatherRes[0],
              air: airRes[0],
              forecast: forecastRes[0]
            });
          })
          .fail(function (jqXHR, textStatus, errorThrown) {
            deferred.reject({ customError: `Failed to fetch weather data for "${cityName}". ${errorThrown || textStatus}` });
          });
      })
      .fail(function (jqXHR, textStatus, errorThrown) {
        if (jqXHR.status === 401) {
          deferred.reject({ customError: "Invalid API key. Please set a valid OpenWeatherMap API key in script.js." });
        } else {
          deferred.reject({ customError: `Failed to find city "${cityName}". ${errorThrown || textStatus}` });
        }
      });

    return deferred.promise();
  }

  function renderWeatherCard(prefix, data) {
    const { geo, weather, air } = data;
    const w = weather;

    $(`#${prefix}-name`).text(geo.name);
    $(`#${prefix}-country`).text(
      (geo.state ? geo.state + ", " : "") + (geo.country || "")
    );

    const iconCode = w.weather[0].icon;
    $(`#${prefix}-icon`).attr("src", getWeatherIconUrl(iconCode)).attr("alt", w.weather[0].description);
    $(`#${prefix}-desc`).text(w.weather[0].description);

    $(`#${prefix}-temp`).text(convertTemp(w.main.temp));
    $(`#${prefix}-unit`).text(getUnitSymbol());

    $(`#${prefix}-feels`).text(convertTemp(w.main.feels_like) + getUnitSymbol());
    $(`#${prefix}-humidity`).text(w.main.humidity + "%");
    $(`#${prefix}-wind`).text(w.wind.speed + " m/s");
    $(`#${prefix}-pressure`).text(w.main.pressure + " hPa");
    $(`#${prefix}-visibility`).text((w.visibility / 1000).toFixed(1) + " km");
    $(`#${prefix}-clouds`).text(w.clouds.all + "%");

    const gradient = getWeatherGradient(w.weather[0].main);
    $(`#header-${prefix}`).css("background", gradient);
    $(`#header-${prefix}`).css("color", "#fff");

    renderAQI(prefix, air);
  }

  function renderAQI(prefix, airData) {
    const aqi = airData.list[0].main.aqi;
    const components = airData.list[0].components;
    const aqiInfo = getAqiInfo(aqi);

    const aqiCard = $(`#aqi-card-${prefix}`);
    aqiCard.removeClass("aqi-good aqi-fair aqi-moderate aqi-poor aqi-very-poor");
    aqiCard.addClass(aqiInfo.cssClass);

    $(`#${prefix}-aqi-label`).text(aqiInfo.label);
    $(`#${prefix}-aqi-value`).text(aqi + " / 5");

    const pollutants = [
      { name: "PM2.5", value: components.pm2_5, unit: "μg/m³" },
      { name: "PM10", value: components.pm10, unit: "μg/m³" },
      { name: "O₃", value: components.o3, unit: "μg/m³" },
      { name: "NO₂", value: components.no2, unit: "μg/m³" },
      { name: "SO₂", value: components.so2, unit: "μg/m³" },
      { name: "CO", value: (components.co / 1000).toFixed(2), unit: "mg/m³" }
    ];

    let pollutantHtml = "";
    pollutants.forEach(function (p) {
      pollutantHtml += `
        <div class="pollutant-item">
          <div class="pollutant-name">${p.name}</div>
          <div class="pollutant-value">${p.value} <small>${p.unit}</small></div>
        </div>`;
    });
    $(`#${prefix}-pollutants`).html(pollutantHtml);
  }

  function renderForecastChart(canvasId, forecastData, cityName, labelSpanId) {
    $(labelSpanId).text(cityName);

    const dailyData = [];
    const seenDates = {};

    forecastData.list.forEach(function (item) {
      const date = new Date(item.dt * 1000);
      const dateStr = date.toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" });
      const hour = date.getHours();

      if (!seenDates[dateStr] || Math.abs(hour - 12) < Math.abs(seenDates[dateStr].hour - 12)) {
        seenDates[dateStr] = {
          hour: hour,
          temp: item.main.temp,
          tempMin: item.main.temp_min,
          tempMax: item.main.temp_max,
          label: dateStr,
          icon: item.weather[0].icon,
          desc: item.weather[0].description
        };
      }
    });

    Object.keys(seenDates).slice(0, 5).forEach(function (key) {
      dailyData.push(seenDates[key]);
    });

    const labels = dailyData.map(d => d.label);
    const temps = dailyData.map(d =>
      isFahrenheit ? parseFloat(kelvinToFahrenheit(d.temp)) : parseFloat(kelvinToCelsius(d.temp))
    );
    const tempMaxs = dailyData.map(d =>
      isFahrenheit ? parseFloat(kelvinToFahrenheit(d.tempMax)) : parseFloat(kelvinToCelsius(d.tempMax))
    );
    const tempMins = dailyData.map(d =>
      isFahrenheit ? parseFloat(kelvinToFahrenheit(d.tempMin)) : parseFloat(kelvinToCelsius(d.tempMin))
    );

    const ctx = document.getElementById(canvasId).getContext("2d");

    if (canvasId === "chart-city1" && chart1Instance) {
      chart1Instance.destroy();
    }
    if (canvasId === "chart-city2" && chart2Instance) {
      chart2Instance.destroy();
    }

    const gradient = ctx.createLinearGradient(0, 0, 0, 280);
    gradient.addColorStop(0, canvasId === "chart-city1" ? "rgba(29,161,242,0.3)" : "rgba(179,136,255,0.3)");
    gradient.addColorStop(1, "rgba(0,0,0,0)");

    const lineColor = canvasId === "chart-city1" ? "#1da1f2" : "#b388ff";

    const chartInstance = new Chart(ctx, {
      type: "line",
      data: {
        labels: labels,
        datasets: [
          {
            label: `Avg Temp (${getUnitSymbol()})`,
            data: temps,
            borderColor: lineColor,
            backgroundColor: gradient,
            fill: true,
            tension: 0.4,
            pointBackgroundColor: lineColor,
            pointBorderColor: "#fff",
            pointBorderWidth: 2,
            pointRadius: 5,
            pointHoverRadius: 7,
            borderWidth: 3
          },
          {
            label: `Max (${getUnitSymbol()})`,
            data: tempMaxs,
            borderColor: "rgba(255,82,82,0.7)",
            backgroundColor: "transparent",
            borderDash: [5, 5],
            tension: 0.4,
            pointRadius: 3,
            borderWidth: 2
          },
          {
            label: `Min (${getUnitSymbol()})`,
            data: tempMins,
            borderColor: "rgba(23,208,208,0.7)",
            backgroundColor: "transparent",
            borderDash: [5, 5],
            tension: 0.4,
            pointRadius: 3,
            borderWidth: 2
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: {
          intersect: false,
          mode: "index"
        },
        plugins: {
          legend: {
            labels: {
              color: "#8899a6",
              font: { family: "Inter", size: 11 },
              usePointStyle: true,
              pointStyle: "circle"
            }
          },
          tooltip: {
            backgroundColor: "rgba(15,25,35,0.95)",
            titleColor: "#e8edf2",
            bodyColor: "#8899a6",
            borderColor: "rgba(255,255,255,0.1)",
            borderWidth: 1,
            padding: 12,
            cornerRadius: 8,
            titleFont: { family: "Inter", weight: "600" },
            bodyFont: { family: "Inter" }
          }
        },
        scales: {
          x: {
            ticks: { color: "#5b7083", font: { family: "Inter", size: 11 } },
            grid: { color: "rgba(255,255,255,0.04)" }
          },
          y: {
            ticks: {
              color: "#5b7083",
              font: { family: "Inter", size: 11 },
              callback: function (value) { return value + getUnitSymbol(); }
            },
            grid: { color: "rgba(255,255,255,0.04)" }
          }
        }
      }
    });

    if (canvasId === "chart-city1") chart1Instance = chartInstance;
    else chart2Instance = chartInstance;
  }

  function loadHistory() {
    const history = JSON.parse(localStorage.getItem("weatherHistory") || "[]");
    renderHistory(history);
  }

  function saveToHistory(city1, city2) {
    let history = JSON.parse(localStorage.getItem("weatherHistory") || "[]");

    if (history.length > 0 && history[0].city1.toLowerCase() === city1.toLowerCase() && history[0].city2.toLowerCase() === city2.toLowerCase()) {
      history[0].time = formatHistoryTime();
      localStorage.setItem("weatherHistory", JSON.stringify(history));
      renderHistory(history);
      return;
    }

    history.unshift({
      city1: city1,
      city2: city2,
      time: formatHistoryTime()
    });

    history = history.slice(0, 10);
    localStorage.setItem("weatherHistory", JSON.stringify(history));
    renderHistory(history);
  }

  function renderHistory(history) {
    const list = $("#history-list");
    list.empty();

    if (history.length === 0) {
      $("#history-empty").show();
      return;
    }

    $("#history-empty").hide();

    history.forEach(function (item, index) {
      const li = $(`
        <li class="history-item" data-city1="${item.city1}" data-city2="${item.city2}" title="Click to re-fetch">
          <div class="history-icon"><i class="fas fa-arrows-left-right"></i></div>
          <div class="history-cities">
            <div class="history-pair">${item.city1} vs ${item.city2}</div>
            <div class="history-time">${item.time}</div>
          </div>
        </li>`);
      list.append(li);
    });
  }

  function clearHistory() {
    localStorage.removeItem("weatherHistory");
    renderHistory([]);
  }

  function startComparison() {
    const city1 = $.trim($("#city1-input").val());
    const city2 = $.trim($("#city2-input").val());

    if (!city1 || !city2) {
      showAlert("Please enter both city names to compare.", "warning");
      return;
    }

    if (city1.toLowerCase() === city2.toLowerCase()) {
      showAlert("Please enter two different cities for comparison.", "warning");
      return;
    }

    $("#welcome-state").hide();
    $("#result-section").hide();
    $(".fade-in-up").removeClass("fade-in-up stagger-1 stagger-2 stagger-3 stagger-4");
    $("#skeleton-section").fadeIn(200);

    $("#alert-container").empty();

    $.when(
      fetchAllCityData(city1),
      fetchAllCityData(city2)
    )
      .done(function (data1, data2) {
        city1DataCache = data1;
        city2DataCache = data2;

        renderWeatherCard("city1", data1);
        renderWeatherCard("city2", data2);
        renderForecastChart("chart-city1", data1.forecast, data1.geo.name, "#chart-city1-name");
        renderForecastChart("chart-city2", data2.forecast, data2.geo.name, "#chart-city2-name");

        $("#skeleton-section").hide();
        $("#result-section").css("display", "block").hide().fadeIn(600);

        $("#card-city1").addClass("fade-in-up stagger-1");
        $("#card-city2").addClass("fade-in-up stagger-2");
        $(".chart-section").each(function (i) {
          $(this).addClass("fade-in-up stagger-" + (i + 3));
        });

        $(".detail-item").each(function (i) {
          var $item = $(this);
          setTimeout(function () {
            $item.addClass("data-flash");
          }, 200 + (i * 60));
        });

        setTimeout(function () {
          $(".fade-in-up").css("opacity", "1");
          $(".data-flash").removeClass("data-flash");
        }, 1500);

        saveToHistory(data1.geo.name, data2.geo.name);

        showAlert(`Showing comparison: <strong>${data1.geo.name}</strong> vs <strong>${data2.geo.name}</strong>`, "success");
      })
      .fail(function (error) {
        $("#skeleton-section").hide();
        $("#welcome-state").fadeIn(400);
        const msg = error.customError || "An unexpected error occurred. Please try again.";
        showAlert(msg, "danger");
      });
  }

  $("#btn-compare").on("click", function () {
    startComparison();
  });

  $("#city1-input, #city2-input").on("keypress", function (e) {
    if (e.which === 13) {
      $(".autocomplete-dropdown").removeClass("show");
      startComparison();
    }
  });

  $("#unit-toggle").on("change", function () {
    isFahrenheit = $(this).is(":checked");

    if (isFahrenheit) {
      $("#label-fahrenheit").addClass("active-unit");
      $("#label-celsius").removeClass("active-unit");
    } else {
      $("#label-celsius").addClass("active-unit");
      $("#label-fahrenheit").removeClass("active-unit");
    }

    if (city1DataCache && city2DataCache) {
      renderWeatherCard("city1", city1DataCache);
      renderWeatherCard("city2", city2DataCache);
      renderForecastChart("chart-city1", city1DataCache.forecast, city1DataCache.geo.name, "#chart-city1-name");
      renderForecastChart("chart-city2", city2DataCache.forecast, city2DataCache.geo.name, "#chart-city2-name");
    }
  });

  $(document).on("click", ".history-item", function () {
    const c1 = $(this).data("city1");
    const c2 = $(this).data("city2");
    $("#city1-input").val(c1);
    $("#city2-input").val(c2);
    startComparison();
  });

  $("#btn-clear-history").on("click", function () {
    clearHistory();
  });

  let autocompleteTimer = null;

  $(".city-autocomplete").on("input", function () {
    const $input = $(this);
    const query = $.trim($input.val());
    const dropdownId = $input.attr("id") === "city1-input" ? "#autocomplete-city1" : "#autocomplete-city2";
    const $dropdown = $(dropdownId);

    clearTimeout(autocompleteTimer);

    if (query.length < 2) {
      $dropdown.removeClass("show").empty();
      return;
    }

    autocompleteTimer = setTimeout(function () {
      $.ajax({
        url: `${BASE_URL}/geo/1.0/direct`,
        method: "GET",
        dataType: "json",
        data: {
          q: query,
          limit: 5,
          appid: API_KEY
        }
      })
      .done(function (results) {
        $dropdown.empty();

        if (!results || results.length === 0) {
          $dropdown.html('<li class="ac-empty"><i class="fas fa-search"></i> No cities found</li>');
          $dropdown.addClass("show");
          return;
        }

        results.forEach(function (city) {
          const statePart = city.state ? city.state + ", " : "";
          const li = $(`
            <li data-name="${city.name}" data-country="${city.country}" data-state="${city.state || ""}">
              <div class="ac-icon"><i class="fas fa-location-dot"></i></div>
              <div class="ac-info">
                <div class="ac-city">${city.name}</div>
                <div class="ac-country">${statePart}${city.country}</div>
              </div>
            </li>
          `);
          $dropdown.append(li);
        });

        $dropdown.addClass("show");
      })
      .fail(function () {
        $dropdown.removeClass("show").empty();
      });
    }, 300);
  });

  $(document).on("click", ".autocomplete-dropdown li:not(.ac-empty)", function () {
    const cityName = $(this).data("name");
    const $dropdown = $(this).closest(".autocomplete-dropdown");
    const inputId = $dropdown.attr("id") === "autocomplete-city1" ? "#city1-input" : "#city2-input";

    $(inputId).val(cityName);
    $dropdown.removeClass("show").empty();
  });

  $(document).on("click", function (e) {
    if (!$(e.target).closest(".search-input-group").length) {
      $(".autocomplete-dropdown").removeClass("show");
    }
  });

  $(document).on("keydown", function (e) {
    if (e.key === "Escape") {
      $(".autocomplete-dropdown").removeClass("show");
    }
  });

  loadHistory();

});
