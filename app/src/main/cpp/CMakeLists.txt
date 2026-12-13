cmake_minimum_required(VERSION 3.22.1)
project(libretro-bridge C)

add_library(libretro-bridge SHARED libretro-bridge.c)

find_library(log-lib log)
find_library(android-lib android)

target_link_libraries(libretro-bridge ${log-lib} ${android-lib} dl m)
